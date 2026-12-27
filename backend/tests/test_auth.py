import jwt
import pytest

from app import auth
from app.config import settings


@pytest.fixture
def google(client, monkeypatch):
    def _google(email, verified=True):
        monkeypatch.setattr(settings, "GOOGLE_CLIENT_ID", "client")
        claims = {"email": email, "email_verified": verified, "name": "From Google"}
        monkeypatch.setattr(auth.id_token, "verify_oauth2_token", lambda *args, **kwargs: claims)
        return client.post("/api/auth/google", json={"credential": "x"})

    return _google


def _login(client, email, password):
    return client.post("/api/auth/login", json={"email": email, "password": password})


def test_sign_in_ignores_case_and_spaces_in_the_email(client, sign_up):
    sign_up("asha@example.com")

    response = _login(client, " Asha@Example.com ", "correct horse")

    assert response.status_code == 200
    assert response.json()["user"] == {"email": "asha@example.com", "name": "Asha"}


def test_a_mistyped_email_does_not_create_an_account(client):
    assert _login(client, "typo@example.com", "correct horse").status_code == 401
    assert _login(client, "typo@example.com", "correct horse").status_code == 401


def test_wrong_and_overlong_passwords_are_rejected(client, me):
    assert _login(client, "asha@example.com", "guess").status_code == 401
    assert _login(client, "asha@example.com", "x" * 100).status_code == 401


def test_an_email_can_only_be_registered_once(client, me):
    body = {"email": "ASHA@example.com", "name": "Other", "password": "another password"}

    assert client.post("/api/auth/register", json=body).status_code == 409


@pytest.mark.parametrize("change", [{"password": "short"}, {"password": "é" * 40}, {"email": "nope"}, {"name": "  "}])
def test_registration_checks_its_input(client, change):
    body = {"email": "a@example.com", "name": "A", "password": "long enough", **change}

    assert client.post("/api/auth/register", json=body).status_code == 422


def test_a_password_cannot_open_a_google_account(client, google):
    assert google("g@example.com").status_code == 200

    assert _login(client, "g@example.com", "attacker password").status_code == 401


def test_google_does_not_join_an_account_someone_else_may_have_made(google, sign_up):
    sign_up("victim@example.com")

    assert google("victim@example.com").status_code == 409


def test_google_accounts_need_a_verified_email(google):
    assert google("g@example.com", verified=False).status_code == 401


@pytest.mark.parametrize(
    "token",
    [None, "user_1_x", jwt.encode({"sub": "1"}, "change-this-in-production-please-ok", algorithm="HS256")],
)
def test_missing_and_forged_tokens_are_rejected(client, me, token):
    headers = {"Authorization": f"Bearer {token}"} if token else {}

    assert client.get("/api/courses", headers=headers).status_code == 401
