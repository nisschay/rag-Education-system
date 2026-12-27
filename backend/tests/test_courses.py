import json

import pytest
from google.genai import errors
from sqlalchemy import func, select

from app import library
from app.config import settings
from app.database import SessionLocal
from app.models import Chunk, File, Message
from tests import files

CELLS = files.pdf("Mitochondria release energy from glucose", "Ribosomes assemble proteins from amino acids")


def _course(client, headers, name="Biology"):
    return client.post("/api/courses", json={"name": name}, headers=headers).json()["id"]


def _upload(client, headers, course, *uploads):
    parts = [("files", (name, content)) for name, content in uploads]
    return client.post(f"/api/courses/{course}/files", files=parts, headers=headers).json()


def _ask(client, headers, course, question="How do ribosomes make proteins?"):
    response = client.post(f"/api/courses/{course}/messages", json={"question": question}, headers=headers)
    assert response.status_code == 200, response.text
    return [json.loads(line.removeprefix("data: ")) for line in response.text.split("\n\n") if line]


def _count(model):
    with SessionLocal() as db:
        return db.scalar(select(func.count()).select_from(model))


@pytest.fixture
def course(client, me):
    course = _course(client, me)
    assert _upload(client, me, course, ("cells.pdf", CELLS))["skipped"] == []
    return course


def test_an_answer_streams_and_keeps_its_sources(client, me, course):
    *parts, last = _ask(client, me, course)

    assert [part["text"] for part in parts] == ["It is covered ", "in your notes [1]."]
    question, answer = last["messages"]
    assert answer["content"] == "It is covered in your notes [1]."
    [source] = answer["sources"]
    assert (source["number"], source["file"], source["label"]) == (1, "cells.pdf", "pages 1-2")
    assert client.get(f"/api/courses/{course}/messages", headers=me).json() == [question, answer]


def test_the_closest_file_comes_first(client, me, course, fake_gemini):
    _upload(client, me, course, ("law.pdf", files.pdf("Contracts need an offer and acceptance")))

    _ask(client, me, course, "When is there an offer and acceptance?")

    assert "[1] law.pdf, page 1" in fake_gemini.requests[-1].instruction


def test_follow_up_questions_carry_the_conversation(client, me, course, fake_gemini):
    _ask(client, me, course, "How do ribosomes make proteins?")
    _ask(client, me, course, "Say that more simply")

    turns = [(turn.role, turn.parts[0].text) for turn in fake_gemini.requests[-1].contents]
    assert turns == [
        ("user", "How do ribosomes make proteins?"),
        ("model", "It is covered in your notes [1]."),
        ("user", "Say that more simply"),
    ]
    assert "ribosomes" in fake_gemini.embedded[-1]


def test_nobody_can_reach_another_persons_course(client, sign_up, me, course, fake_gemini):
    other = sign_up("other@example.com")
    [file] = client.get(f"/api/courses/{course}/files", headers=me).json()
    path = f"/api/courses/{course}"

    responses = [
        client.get(path, headers=other),
        client.delete(path, headers=other),
        client.get(f"{path}/files", headers=other),
        client.post(f"{path}/files", files=[("files", ("a.pdf", CELLS))], headers=other),
        client.delete(f"{path}/files/{file['id']}", headers=other),
        client.get(f"{path}/messages", headers=other),
        client.delete(f"{path}/messages", headers=other),
        client.post(f"{path}/messages", json={"question": "What is in here?"}, headers=other),
        client.delete(f"/api/courses/{_course(client, other)}/files/{file['id']}", headers=other),
    ]

    assert [response.status_code for response in responses] == [404] * len(responses)
    assert fake_gemini.requests == []
    assert client.get("/api/courses", headers=me).json()[0]["file_count"] == 1


def test_a_deleted_file_is_no_longer_used(client, me, course, fake_gemini):
    [file] = client.get(f"/api/courses/{course}/files", headers=me).json()

    assert client.delete(f"/api/courses/{course}/files/{file['id']}", headers=me).status_code == 204
    _ask(client, me, course)

    assert "Ribosomes" not in fake_gemini.requests[-1].instruction
    assert _count(Chunk) == 0


def test_deleting_a_course_deletes_everything_in_it(client, me, course):
    _ask(client, me, course)

    assert client.delete(f"/api/courses/{course}", headers=me).status_code == 204
    assert [_count(model) for model in (File, Chunk, Message)] == [0, 0, 0]


def test_files_that_cannot_be_used_are_reported(client, me, course):
    result = _upload(client, me, course, ("again.pdf", CELLS), ("notes.txt", b"hi"), ("law.pdf", files.pdf("Law")))

    assert [file["name"] for file in result["added"]] == ["law.pdf"]
    assert {file["name"]: file["reason"] for file in result["skipped"]} == {
        "again.pdf": "This file is already in the course.",
        "notes.txt": "Only PDF, DOCX and PPTX files are supported.",
    }


def test_a_file_that_fails_to_index_says_so(client, me, fake_gemini):
    course = _course(client, me)
    fake_gemini.error = errors.ClientError(400, {"error": {"message": "secret detail"}})

    _upload(client, me, course, ("cells.pdf", CELLS))

    [file] = client.get(f"/api/courses/{course}/files", headers=me).json()
    assert (file["status"], file["error"]) == ("failed", "The AI service did not answer. Try again in a minute.")


def test_waiting_files_are_picked_up_after_a_restart(client, me, monkeypatch):
    course = _course(client, me)
    with monkeypatch.context() as stopped:
        stopped.setattr(library, "index_file", lambda file_id: None)
        _upload(client, me, course, ("cells.pdf", CELLS))
    assert client.get(f"/api/courses/{course}/files", headers=me).json()[0]["status"] == "pending"

    library.index_unfinished()

    assert client.get(f"/api/courses/{course}/files", headers=me).json()[0]["status"] == "ready"


def test_a_failed_answer_is_explained_and_not_saved(client, me, course, fake_gemini, monkeypatch):
    monkeypatch.setattr(library, "search", lambda *args: [])
    fake_gemini.error = errors.ClientError(429, {"error": {"message": "secret detail"}})

    [event] = _ask(client, me, course)

    assert event == {"error": "The AI service is over its request limit. Try again in a minute."}
    assert client.get(f"/api/courses/{course}/messages", headers=me).json() == []


def test_clearing_the_chat_does_not_reset_the_daily_limit(client, me, course, monkeypatch):
    monkeypatch.setattr(settings, "DAILY_QUESTION_LIMIT", 1)
    _ask(client, me, course)

    assert client.delete(f"/api/courses/{course}/messages", headers=me).status_code == 204
    assert client.get(f"/api/courses/{course}/messages", headers=me).json() == []
    response = client.post(f"/api/courses/{course}/messages", json={"question": "Another?"}, headers=me)
    assert response.status_code == 429


def test_courses_have_a_limit(client, me, monkeypatch):
    monkeypatch.setattr(settings, "MAX_COURSES", 1)
    _course(client, me)

    assert client.post("/api/courses", json={"name": "Two"}, headers=me).status_code == 400
