import sys
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from .api import router
from .db import connect

app = FastAPI(title="Переговорная", docs_url="/api/docs", openapi_url="/api/openapi.json")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _loopback(host: str) -> bool:
    name = host.split(":", 1)[0].lower()
    return name in ("localhost", "127.0.0.1", "::1")


@app.middleware("http")
async def origin_guard(request: Request, call_next):
    if request.method not in ("GET", "HEAD", "OPTIONS"):
        origin = request.headers.get("origin")
        sec_fetch = request.headers.get("sec-fetch-site")
        host = request.headers.get("host", "")
        origin_host = origin.split("://", 1)[1].split("/", 1)[0] if origin and "://" in origin else ""
        same_host = origin_host == host
        # Allow any loopback origin (dev proxies use different ports)
        loopback = _loopback(origin_host) and _loopback(host)
        if sec_fetch == "cross-site" or (origin and not same_host and not loopback):
            return JSONResponse({"detail": "У вас нет доступа к этому действию."}, status_code=403)
    return await call_next(request)


@app.exception_handler(Exception)
async def unhandled(request: Request, exc: Exception):
    import logging
    logging.getLogger("peregovornaya").exception("Unhandled error")
    return JSONResponse({"detail": "Ошибка сервера. Попробуйте ещё раз."}, status_code=500)


app.include_router(router)

DIST = Path(__file__).resolve().parent.parent.parent / "frontend" / "dist"
if DIST.exists():
    app.mount("/", StaticFiles(directory=DIST, html=True), name="frontend")


def make_admin(email: str) -> int:
    email = email.strip().lower()
    conn = connect()
    try:
        user = conn.execute(
            "SELECT id, name, role FROM users WHERE email = ? AND password IS NOT NULL", (email,)
        ).fetchone()
        admin = conn.execute("SELECT id FROM users WHERE role = 'admin'").fetchone()
        if not user or (admin and admin["id"] != user["id"]):
            print("Сначала зарегистрируйте этот адрес на сайте." if not user
                  else "Администратор уже назначен.")
            return 1
        conn.execute("UPDATE users SET role = 'admin' WHERE id = ?", (user["id"],))
        conn.commit()
        print(f"Пользователь {user['name']} получил роль администратора.")
        return 0
    finally:
        conn.close()


if __name__ == "__main__":
    if len(sys.argv) >= 3 and sys.argv[1] == "admin":
        sys.exit(make_admin(sys.argv[2]))
    import uvicorn
    uvicorn.run("app.main:app", host="127.0.0.1", port=8000, reload=True)
