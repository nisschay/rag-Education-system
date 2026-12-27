"""The only module that talks to Gemini."""
import logging
import time
from collections.abc import Iterator
from functools import lru_cache

import numpy as np
from google import genai
from google.genai import errors, types

from app.config import settings

logger = logging.getLogger(__name__)

EMBEDDING_SIZE = 768
EMBEDDING_BATCH = 50
RETRY_DELAYS = (2, 10, 30)
RETRYABLE = {429, 500, 503}


class GeminiError(Exception):
    """The message is safe to show to users."""


@lru_cache
def _client() -> genai.Client:
    if not settings.GEMINI_API_KEY:
        raise GeminiError("The server has no Gemini API key, so it cannot answer yet.")
    return genai.Client(api_key=settings.GEMINI_API_KEY)


def _explain(error: errors.APIError) -> GeminiError:
    logger.error("Gemini request failed: %s", error)
    if error.code == 429:
        return GeminiError("The AI service is over its request limit. Try again in a minute.")
    return GeminiError("The AI service did not answer. Try again in a minute.")


def _embed(texts: list[str], task: str) -> np.ndarray:
    try:
        response = _client().models.embed_content(
            model=settings.GEMINI_EMBEDDING_MODEL,
            contents=texts,
            config=types.EmbedContentConfig(task_type=task, output_dimensionality=EMBEDDING_SIZE),
        )
    except errors.APIError as error:
        raise _explain(error) from error
    vectors = np.array([item.values for item in response.embeddings], dtype=np.float32)
    # Shortened Gemini vectors are not unit length, and search relies on that.
    return vectors / np.linalg.norm(vectors, axis=1, keepdims=True)


def embed_query(text: str) -> np.ndarray:
    return _embed([text], "RETRIEVAL_QUERY")[0]


def embed_documents(texts: list[str]) -> list[np.ndarray]:
    """Embed many texts, waiting out short rate limits. Meant for background work."""
    vectors: list[np.ndarray] = []
    for start in range(0, len(texts), EMBEDDING_BATCH):
        batch = texts[start : start + EMBEDDING_BATCH]
        for delay in (*RETRY_DELAYS, None):
            try:
                vectors.extend(_embed(batch, "RETRIEVAL_DOCUMENT"))
                break
            except GeminiError as error:
                cause = error.__cause__
                if delay is None or not isinstance(cause, errors.APIError) or cause.code not in RETRYABLE:
                    raise
                time.sleep(delay)
    return vectors


def stream_answer(instruction: str, turns: list[tuple[str, str]]) -> Iterator[str]:
    """Yield the answer as it is written. Turns are (role, text), oldest first."""
    contents = [
        types.Content(role="model" if role == "assistant" else "user", parts=[types.Part(text=text)])
        for role, text in turns
    ]
    try:
        for part in _client().models.generate_content_stream(
            model=settings.GEMINI_MODEL,
            contents=contents,
            config=types.GenerateContentConfig(system_instruction=instruction),
        ):
            if part.text:
                yield part.text
    except errors.APIError as error:
        raise _explain(error) from error
