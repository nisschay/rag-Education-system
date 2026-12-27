"""Accounts and sign-in."""
from datetime import timedelta
from typing import Annotated

import bcrypt
import jwt
from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token
from pydantic import BaseModel, Field, StringConstraints, field_validator
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.models import User, now

router = APIRouter(prefix="/api/auth", tags=["auth"])

TOKEN_LIFETIME = timedelta(days=7)
ALGORITHM = "HS256"

Email = Annotated[
    str,
    StringConstraints(strip_whitespace=True, to_lower=True, max_length=255, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$"),
]
DB = Annotated[Session, Depends(get_db)]


class Credentials(BaseModel):
    email: Email
    password: str


class Registration(BaseModel):
    email: Email
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=150)]
    password: str = Field(min_length=8)

    @field_validator("password")
    @classmethod
    def fits_bcrypt(cls, password: str) -> str:
        if len(password.encode()) > 72:
            raise ValueError("Password can be at most 72 characters")
        return password


class GoogleCredential(BaseModel):
    credential: str


def _session(user: User) -> dict:
    token = jwt.encode({"sub": str(user.id), "exp": now() + TOKEN_LIFETIME}, settings.SECRET_KEY, algorithm=ALGORITHM)
    return {"token": token, "user": {"email": user.email, "name": user.name}}


def _find(db: Session, email: str) -> User | None:
    return db.scalar(select(User).where(User.email == email))


def current_user(
    db: DB, credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(HTTPBearer(auto_error=False))]
) -> User:
    try:
        payload = jwt.decode(credentials.credentials, settings.SECRET_KEY, algorithms=[ALGORITHM])
        user = db.get(User, int(payload["sub"]))
    except (AttributeError, KeyError, ValueError, jwt.InvalidTokenError):
        user = None
    if user is None:
        raise HTTPException(401, "Sign in to continue.")
    return user


CurrentUser = Annotated[User, Depends(current_user)]


@router.post("/register", status_code=201)
def register(body: Registration, db: DB) -> dict:
    user = User(
        email=body.email,
        name=body.name,
        password_hash=bcrypt.hashpw(body.password.encode(), bcrypt.gensalt()).decode(),
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        raise HTTPException(409, "An account with this email already exists. Sign in instead.") from None
    return _session(user)


@router.post("/login")
def login(body: Credentials, db: DB) -> dict:
    user = _find(db, body.email)
    if user and not user.password_hash:
        raise HTTPException(401, "This account uses Google. Continue with Google instead.")
    password = body.password.encode()
    if not user or len(password) > 72 or not bcrypt.checkpw(password, user.password_hash.encode()):
        raise HTTPException(401, "Email or password is incorrect.")
    return _session(user)


@router.post("/google")
def google(body: GoogleCredential, db: DB) -> dict:
    if not settings.GOOGLE_CLIENT_ID:
        raise HTTPException(503, "Google sign-in is not set up on this server.")
    try:
        claims = id_token.verify_oauth2_token(
            body.credential, google_requests.Request(), settings.GOOGLE_CLIENT_ID, clock_skew_in_seconds=30
        )
    except ValueError:
        raise HTTPException(401, "Google sign-in failed. Try again.") from None
    if not claims.get("email_verified"):
        raise HTTPException(401, "Verify your email address with Google first.")

    email = claims["email"].lower()
    user = _find(db, email)
    if user and user.password_hash:
        # Emails are not verified at sign-up, so whoever set this password may not own the
        # address. Joining the two accounts would let them read what is uploaded next.
        raise HTTPException(409, "This email already signs in with a password. Use that instead.")
    if not user:
        user = User(email=email, name=(claims.get("name") or email.split("@")[0])[:150])
        db.add(user)
        db.commit()
    return _session(user)
