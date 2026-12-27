"""Indexes files and finds the passages that match a question."""
import logging
from typing import NamedTuple

import numpy as np
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import documents, gemini
from app.database import SessionLocal
from app.models import Chunk, File

logger = logging.getLogger(__name__)


class Passage(NamedTuple):
    file: str
    label: str
    text: str


def index_file(file_id: int) -> None:
    """Split and embed one file. Runs in the background after an upload."""
    with SessionLocal() as db:
        file = db.get(File, file_id)
        if file is None:
            return
        try:
            chunks = documents.chunk(file.sections)
            titled = [f"{file.name}\n{chunk.text}" for chunk in chunks]
            vectors = gemini.embed_documents(titled)
            db.add_all(
                Chunk(file_id=file_id, label=chunk.label, text=chunk.text, embedding=vector.tobytes())
                for chunk, vector in zip(chunks, vectors, strict=True)
            )
            file.status = "ready"
            db.commit()
        except Exception as error:
            db.rollback()
            logger.exception("Could not index file %s", file_id)
            # The file may have been deleted while it was being indexed.
            if (file := db.get(File, file_id, populate_existing=True)) is not None:
                file.status = "failed"
                file.error = str(error) if isinstance(error, gemini.GeminiError) else "The file could not be processed."
                db.commit()


def index_unfinished() -> None:
    """Pick up files that were waiting when the server last stopped."""
    with SessionLocal() as db:
        waiting = db.scalars(select(File.id).where(File.status == "pending")).all()
    for file_id in waiting:
        index_file(file_id)


def search(db: Session, course_id: int, query: str, limit: int = 6) -> list[Passage]:
    """The closest passages in a course, best first.

    Compares against every chunk. A course has at most a few thousand, so an exact search
    takes milliseconds and needs no separate vector database.
    """
    in_course = select(Chunk.id, Chunk.embedding).join(File).where(File.course_id == course_id, File.status == "ready")
    rows = db.execute(in_course).all()
    if not rows:
        return []

    matrix = np.frombuffer(b"".join(row.embedding for row in rows), dtype=np.float32).reshape(len(rows), -1)
    scores = matrix @ gemini.embed_query(query)
    best = [rows[index].id for index in np.argsort(-scores)[:limit]]

    found = {
        chunk_id: Passage(name, label, text)
        for chunk_id, name, label, text in db.execute(
            select(Chunk.id, File.name, Chunk.label, Chunk.text).join(File).where(Chunk.id.in_(best))
        )
    }
    return [found[chunk_id] for chunk_id in best if chunk_id in found]
