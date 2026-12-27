"""Sign-in rules, checked through the HTTP API against a throwaway SQLite database."""
import jwt
import pytest
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.api import auth
from app.core.security import get_current_user
from app.database import get_db
from app.models.schemas import Base, User


@pytest.fixture
def db():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    session = sessionmaker(bind=engine)()
    yield session
    session.close()


@pytest.fixture
def client(db):
    app = FastAPI()
    app.include_router(auth.router)
    app.dependency_overrides[get_db] = lambda: db

    @app.get("/me")
    def me(user: User = Depends(get_current_user)):
        return {"email": user.email}

    return TestClient(app)


def _login(client, email, password):
    return client.post("/api/auth/login", json={"email": email, "password": password})


def _me(client, token):
    return client.get("/me", headers={"Authorization": f"Bearer {token}"})


def test_new_user_can_sign_up_and_use_the_token(client):
    token = _login(client, "a@example.com", "correct horse").json()["access_token"]

    assert _me(client, token).json() == {"email": "a@example.com"}


def test_wrong_password_is_rejected(client):
    _login(client, "a@example.com", "correct horse")

    assert _login(client, "a@example.com", "guess").status_code == 401


def test_a_password_cannot_be_set_on_a_google_account(client, db):
    db.add(User(email="google@example.com", name="Google user"))
    db.commit()

    response = _login(client, "google@example.com", "attacker password")

    assert response.status_code == 401
    assert db.query(User).filter_by(email="google@example.com").one().password_hash is None


def test_made_up_tokens_are_rejected(client):
    _login(client, "a@example.com", "correct horse")

    assert _me(client, "user_1_anything").status_code == 401


def test_tokens_signed_with_a_published_default_secret_are_rejected(client):
    _login(client, "a@example.com", "correct horse")
    forged = jwt.encode({"sub": "1"}, "change-this-in-production", algorithm="HS256")

    assert _me(client, forged).status_code == 401
