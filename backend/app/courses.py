"""Courses and their files."""
import hashlib
from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, UploadFile
from pydantic import BaseModel, StringConstraints
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import documents, library
from app.auth import DB, CurrentUser
from app.config import settings
from app.models import Course, File

router = APIRouter(prefix="/api/courses", tags=["courses"])

MAX_FILES_PER_UPLOAD = 10


class NewCourse(BaseModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
    description: Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)] = ""


def owned_course(course_id: int, user: CurrentUser, db: DB) -> Course:
    """Every route under a course goes through here, so nobody can reach another person's files."""
    course = db.scalar(select(Course).where(Course.id == course_id, Course.user_id == user.id))
    if course is None:
        raise HTTPException(404, "Course not found.")
    return course


OwnedCourse = Annotated[Course, Depends(owned_course)]


def _course(course: Course, file_count: int = 0) -> dict:
    return {
        "id": course.id,
        "name": course.name,
        "description": course.description,
        "created_at": course.created_at,
        "file_count": file_count,
    }


def _file(file: File) -> dict:
    return {"id": file.id, "name": file.name, "size": file.size, "status": file.status, "error": file.error}


def _file_count(db: Session, course: Course) -> int:
    return db.scalar(select(func.count(File.id)).where(File.course_id == course.id))


@router.get("")
def list_courses(user: CurrentUser, db: DB) -> list[dict]:
    rows = db.execute(
        select(Course, func.count(File.id))
        .outerjoin(File)
        .where(Course.user_id == user.id)
        .group_by(Course.id)
        .order_by(Course.created_at.desc(), Course.id.desc())
    )
    return [_course(course, count) for course, count in rows]


@router.post("", status_code=201)
def create_course(body: NewCourse, user: CurrentUser, db: DB) -> dict:
    if db.scalar(select(func.count(Course.id)).where(Course.user_id == user.id)) >= settings.MAX_COURSES:
        raise HTTPException(400, f"You can have up to {settings.MAX_COURSES} courses. Delete one to add another.")
    course = Course(user_id=user.id, name=body.name, description=body.description)
    db.add(course)
    db.commit()
    return _course(course)


@router.get("/{course_id}")
def get_course(course: OwnedCourse, db: DB) -> dict:
    return _course(course, _file_count(db, course))


@router.delete("/{course_id}", status_code=204)
def delete_course(course: OwnedCourse, db: DB) -> None:
    db.delete(course)
    db.commit()


@router.get("/{course_id}/files")
def list_files(course: OwnedCourse, db: DB) -> list[dict]:
    return [_file(file) for file in db.scalars(select(File).where(File.course_id == course.id).order_by(File.id))]


@router.post("/{course_id}/files", status_code=201)
def upload_files(course: OwnedCourse, files: list[UploadFile], background: BackgroundTasks, db: DB) -> dict:
    """Read the files now, so problems are reported at once, and index them in the background."""
    if len(files) > MAX_FILES_PER_UPLOAD:
        raise HTTPException(400, f"Upload up to {MAX_FILES_PER_UPLOAD} files at a time.")
    if _file_count(db, course) + len(files) > settings.MAX_FILES_PER_COURSE:
        raise HTTPException(400, f"A course can have up to {settings.MAX_FILES_PER_COURSE} files.")

    added, skipped = [], []
    for upload in files:
        name = (upload.filename or "Untitled")[-255:]
        try:
            content = upload.file.read(documents.MAX_FILE_BYTES + 1)
            sections = documents.extract(content, name)
        except documents.UnreadableFile as error:
            skipped.append({"name": name, "reason": str(error)})
            continue

        text_hash = hashlib.sha256("\n".join(text for _, text in sections).encode()).hexdigest()
        file = File(course_id=course.id, name=name, size=len(content), sections=sections, text_hash=text_hash)
        db.add(file)
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            skipped.append({"name": name, "reason": "This file is already in the course."})
            continue
        background.add_task(library.index_file, file.id)
        added.append(_file(file))

    return {"added": added, "skipped": skipped}


@router.delete("/{course_id}/files/{file_id}", status_code=204)
def delete_file(file_id: int, course: OwnedCourse, db: DB) -> None:
    file = db.scalar(select(File).where(File.id == file_id, File.course_id == course.id))
    if file is None:
        raise HTTPException(404, "File not found.")
    db.delete(file)
    db.commit()
