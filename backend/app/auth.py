import hashlib
import hmac
import secrets
import time
import uuid
from collections import defaultdict, deque

from fastapi import Depends, HTTPException, Request, Response

from .db import connect

COOKIE_NAME = "catalog_session"
SESSION_LIFETIME = 14 * 24 * 60 * 60


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def hash_password(password: str, salt_hex: str) -> str:
    return hashlib.scrypt(
        password.encode(), salt=bytes.fromhex(salt_hex), n=16384, r=8, p=1, dklen=64
    ).hex()


def make_password(password: str) -> str:
    salt = secrets.token_hex(16)
    return f"{salt}:{hash_password(password, salt)}"


def verify_password(password: str, stored: str | None) -> bool:
    if not stored:
        return False
    try:
        salt, digest = stored.split(":")
        return hmac.compare_digest(hash_password(password, salt), digest)
    except (ValueError, TypeError):
        return False


def cookie_token(request: Request) -> str | None:
    return request.cookies.get(COOKIE_NAME)


def set_session_cookie(response: Response, request: Request, token: str, age: int) -> None:
    secure = request.url.scheme == "https"
    response.set_cookie(
        COOKIE_NAME, token, max_age=age, httponly=True, samesite="lax",
        secure=secure, path="/",
    )


def clear_session_cookie(response: Response, request: Request) -> None:
    response.delete_cookie(COOKIE_NAME, path="/")


def get_db():
    conn = connect()
    try:
        yield conn
    finally:
        conn.close()


def public_user(row) -> dict:
    return {"id": row["id"], "name": row["name"], "email": row["email"], "role": row["role"]}


def current_user(request: Request, db=Depends(get_db)):
    token = cookie_token(request)
    if not token:
        return None
    row = db.execute(
        """SELECT u.id, u.name, u.email, u.role FROM users u
           JOIN sessions s ON s.user_id = u.id
           WHERE s.digest = ? AND s.expires > ?""",
        (hash_token(token), int(time.time() * 1000)),
    ).fetchone()
    return public_user(row) if row else None


def require_user(user=Depends(current_user)) -> dict:
    if not user:
        raise HTTPException(401, "Войдите в аккаунт, чтобы продолжить.")
    return user


def is_staff(user: dict | None) -> bool:
    return bool(user) and user["role"] in ("admin", "moderator")


# --- rate limiting for auth endpoints ---
_attempts: dict[str, deque] = defaultdict(deque)


def check_auth_attempt(client: str) -> None:
    now = time.time()
    bucket = _attempts[client]
    while bucket and now - bucket[0] > 15 * 60:
        bucket.popleft()
    if len(bucket) >= 20:
        raise HTTPException(429, "Слишком много попыток. Попробуйте через 15 минут.")
    bucket.append(now)


def clear_auth_attempts(client: str) -> None:
    _attempts.pop(client, None)


def new_id() -> str:
    return str(uuid.uuid4())
