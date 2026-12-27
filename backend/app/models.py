"""Database tables. Deleting a row deletes everything that belongs to it."""
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import JSON, DateTime, ForeignKey, LargeBinary, String, Text, UniqueConstraint
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


def now() -> datetime:
    return datetime.now(timezone.utc)


def owned_by(column: str) -> Mapped[int]:
    return mapped_column(ForeignKey(column, ondelete="CASCADE"), index=True)


class Base(DeclarativeBase):
    type_annotation_map = {datetime: DateTime(timezone=True)}


class User(Base):
    __tablename__ = "rag_users"

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True)
    name: Mapped[str] = mapped_column(String(150))
    # Empty for people who sign in with Google.
    password_hash: Mapped[Optional[str]] = mapped_column(String(100))
    created_at: Mapped[datetime] = mapped_column(default=now)


class Course(Base):
    __tablename__ = "rag_courses"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = owned_by("rag_users.id")
    name: Mapped[str] = mapped_column(String(120))
    description: Mapped[str] = mapped_column(String(500), default="")
    created_at: Mapped[datetime] = mapped_column(default=now)


class File(Base):
    """The text of an upload. The original file is never stored."""

    __tablename__ = "rag_files"
    __table_args__ = (UniqueConstraint("course_id", "text_hash"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    course_id: Mapped[int] = owned_by("rag_courses.id")
    name: Mapped[str] = mapped_column(String(255))
    size: Mapped[int]
    # [label, text] pairs, where the label is a page or slide such as "page 4".
    sections: Mapped[list] = mapped_column(JSON)
    text_hash: Mapped[str] = mapped_column(String(64))
    status: Mapped[str] = mapped_column(String(10), default="pending")  # pending, ready or failed
    error: Mapped[Optional[str]] = mapped_column(String(300))
    created_at: Mapped[datetime] = mapped_column(default=now)


class Chunk(Base):
    __tablename__ = "rag_chunks"

    id: Mapped[int] = mapped_column(primary_key=True)
    file_id: Mapped[int] = owned_by("rag_files.id")
    label: Mapped[str] = mapped_column(String(50))
    text: Mapped[str] = mapped_column(Text)
    # Unit-length float32 vector.
    embedding: Mapped[bytes] = mapped_column(LargeBinary)


class Message(Base):
    __tablename__ = "rag_messages"

    id: Mapped[int] = mapped_column(primary_key=True)
    course_id: Mapped[int] = owned_by("rag_courses.id")
    role: Mapped[str] = mapped_column(String(10))  # user or assistant
    content: Mapped[str] = mapped_column(Text)
    sources: Mapped[list] = mapped_column(JSON, default=list)
    created_at: Mapped[datetime] = mapped_column(default=now, index=True)


class Question(Base):
    """One row per question asked, kept apart from messages so clearing a chat does not reset the daily limit."""

    __tablename__ = "rag_questions"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = owned_by("rag_users.id")
    created_at: Mapped[datetime] = mapped_column(default=now, index=True)
