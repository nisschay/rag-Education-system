import os
import re
import zlib
from types import SimpleNamespace

os.environ["DATABASE_URL"] = os.environ.get("TEST_DATABASE_URL", "sqlite:///./test.db")
os.environ["GEMINI_API_KEY"] = ""

import numpy as np
import pytest
from fastapi.testclient import TestClient

from app import gemini
from app.database import engine
from app.main import app
from app.models import Base


class FakeGemini:
    """Stands in for the Gemini client. Texts that share words get similar vectors."""

    def __init__(self):
        self.models = self
        self.embedded: list[str] = []
        self.requests: list[SimpleNamespace] = []
        self.answer = ["It is covered ", "in your notes [1]."]
        self.error = None

    def embed_content(self, *, model, contents, config):
        if self.error:
            raise self.error
        self.embedded.extend(contents)
        return SimpleNamespace(embeddings=[SimpleNamespace(values=self._vector(text)) for text in contents])

    def generate_content_stream(self, *, model, contents, config):
        self.requests.append(SimpleNamespace(contents=contents, instruction=config.system_instruction))
        if self.error:
            raise self.error
        for text in self.answer:
            yield SimpleNamespace(text=text)

    @staticmethod
    def _vector(text):
        vector = np.full(gemini.EMBEDDING_SIZE, 0.01)
        for word in re.findall(r"[a-z]{4,}", text.lower()):
            vector[zlib.crc32(word.encode()) % len(vector)] += 1
        return vector.tolist()


@pytest.fixture
def fake_gemini(monkeypatch):
    fake = FakeGemini()
    monkeypatch.setattr(gemini, "_client", lambda: fake)
    monkeypatch.setattr(gemini, "RETRY_DELAYS", (0, 0))
    return fake


@pytest.fixture
def client(fake_gemini):
    Base.metadata.drop_all(engine)
    with TestClient(app) as test_client:
        yield test_client
    Base.metadata.drop_all(engine)


@pytest.fixture
def sign_up(client):
    def _sign_up(email="asha@example.com"):
        response = client.post(
            "/api/auth/register", json={"email": email, "name": "Asha", "password": "correct horse"}
        )
        assert response.status_code == 201, response.text
        return {"Authorization": f"Bearer {response.json()['token']}"}

    return _sign_up


@pytest.fixture
def me(sign_up):
    return sign_up()
