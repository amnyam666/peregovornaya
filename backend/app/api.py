import json
import re
import secrets
import time

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.responses import JSONResponse
from starlette.datastructures import UploadFile as FormUpload

from .auth import (
    check_auth_attempt, clear_auth_attempts, clear_session_cookie, cookie_token,
    current_user, get_db, hash_token, is_staff, make_password, new_id,
    require_user, set_session_cookie, verify_password,
)
from .db import UPLOADS
from .demo import TYPES, demo_listings

router = APIRouter(prefix="/api")

MAX_IMAGE = 3 * 1024 * 1024
MAX_PHOTOS = 6
MAX_BODY = 20 * 1024 * 1024
SESSION_LIFETIME = 14 * 24 * 60 * 60

DETAIL_QUERY = """SELECT l.*, u.name AS owner_name,
  (SELECT ROUND(AVG(rating), 1) FROM reviews WHERE listing_id = l.id) AS rating,
  (SELECT COUNT(*) FROM reviews WHERE listing_id = l.id) AS review_count
  FROM listings l JOIN users u ON u.id = l.owner_id"""

THREADS_QUERY = """SELECT t.id, l.id AS listingId, l.title,
  CASE WHEN l.owner_id = ? THEN guest.name ELSE owner.name END AS otherName
  FROM threads t JOIN listings l ON l.id = t.listing_id
  JOIN users guest ON guest.id = t.guest_id
  JOIN users owner ON owner.id = l.owner_id
  WHERE (l.owner_id = ? OR t.guest_id = ?)"""


def fail(status: int, message: str):
    raise HTTPException(status, message)


def missing():
    fail(404, "Запись не найдена.")


def denied():
    fail(403, "У вас нет доступа к этому действию.")


def value(raw, label: str, min_len: int, max_len: int) -> str:
    text = raw.strip() if isinstance(raw, str) else ""
    if not (min_len <= len(text) <= max_len):
        fail(400, f"{label} — от {min_len} до {max_len} символов.")
    return text


def integer(raw, label: str, min_v: int, max_v: int) -> int:
    try:
        number = int(str(raw).strip())
    except (TypeError, ValueError):
        fail(400, f"{label} — число от {min_v} до {max_v}.")
    if not (min_v <= number <= max_v):
        fail(400, f"{label} — число от {min_v} до {max_v}.")
    return number


def listing(row, viewer: dict | None, with_phone: bool = False) -> dict:
    result = {
        "id": row["id"], "title": row["title"], "type": row["type"],
        "city": row["city"], "address": row["address"],
        "price": row["price"], "capacity": row["capacity"], "area": row["area"],
        "description": row["description"],
        "amenities": json.loads(row["amenities"]),
        "photos": [f"/api/media/{item}" for item in json.loads(row["photos"])],
        "ownerName": row["owner_name"], "rating": row["rating"] or 0,
        "reviewCount": row["review_count"] or 0,
        "own": bool(viewer and viewer["id"] == row["owner_id"]),
        "status": row["status"], "version": row["version"],
    }
    if with_phone:
        result["phone"] = row["phone"]
    if is_staff(viewer) or (viewer and viewer["id"] == row["owner_id"]):
        result["moderatorNote"] = row["moderator_note"]
    return result


def image_type(data: bytes) -> str:
    if len(data) > 10 and data[0] == 255 and data[1] == 216 and data[2] == 255 \
            and data[-2] == 255 and data[-1] == 217:
        return "image/jpeg"
    if len(data) > 32 and list(data[:8]) == [137, 80, 78, 71, 13, 10, 26, 10]:
        return "image/png"
    if len(data) > 16 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    fail(400, "Загрузите фотографии в формате JPEG, PNG или WebP.")


def media_put(image_id: str, data: bytes, content_type: str) -> None:
    (UPLOADS / image_id).write_bytes(content_type.encode() + b"\n" + data)


def media_delete(image_id: str) -> None:
    (UPLOADS / image_id).unlink(missing_ok=True)


def notify(db, user_id: str, kind: str, text: str, link: str = "") -> None:
    db.execute(
        "INSERT INTO notifications (id, user_id, kind, text, link, created) VALUES (?, ?, ?, ?, ?, ?)",
        (new_id(), user_id, kind, text, link, int(time.time() * 1000)),
    )


# ---------- auth ----------

async def read_json(request: Request) -> dict:
    if not request.headers.get("content-type", "").startswith("application/json"):
        fail(415, "Ожидались данные в формате JSON.")
    length = request.headers.get("content-length")
    if length and int(length) > 32768:
        fail(413, "Слишком большой запрос.")
    try:
        data = await request.json()
    except Exception:
        fail(400, "Не удалось прочитать данные.")
    if not isinstance(data, dict):
        fail(400, "Не удалось прочитать данные.")
    return data


@router.post("/login")
@router.post("/register")
async def auth_action(request: Request, response: Response, db=Depends(get_db)):
    client = request.client.host if request.client else "unknown"
    check_auth_attempt(client)
    data = await read_json(request)
    email = value(data.get("email"), "Электронная почта", 5, 200).lower()
    if not re.match(r"^[^\s@]+@[^\s@]+\.[^\s@]+$", email):
        fail(400, "Укажите действительный адрес электронной почты.")
    password = data.get("password") if isinstance(data.get("password"), str) else ""
    if not (10 <= len(password) <= 128):
        fail(400, "Пароль должен содержать от 10 до 128 символов.")

    is_register = request.url.path.endswith("register")
    user = db.execute(
        "SELECT * FROM users WHERE email = ? AND password IS NOT NULL", (email,)
    ).fetchone()
    if is_register:
        name = value(data.get("name"), "Имя", 2, 60)
        user_id = new_id()
        try:
            db.execute(
                "INSERT INTO users (id, name, email, password) VALUES (?, ?, ?, ?)",
                (user_id, name, email, make_password(password)),
            )
            db.commit()
        except Exception:
            db.rollback()
            fail(409, "Такой аккаунт уже зарегистрирован.")
        user = {"id": user_id, "name": name, "email": email, "role": "user"}
    else:
        if not user or not verify_password(password, user["password"]):
            fail(401, "Почта или пароль указаны неверно.")
        user = {"id": user["id"], "name": user["name"], "email": user["email"], "role": user["role"]}
        clear_auth_attempts(client)

    token = secrets.token_urlsafe(32)
    now = int(time.time() * 1000)
    digest = hash_token(token)
    db.execute("DELETE FROM sessions WHERE expires < ? OR digest = ?", (now, digest))
    db.execute("INSERT INTO sessions VALUES (?, ?, ?)", (digest, user["id"], now + SESSION_LIFETIME * 1000))
    db.commit()
    set_session_cookie(response, request, token, SESSION_LIFETIME)
    return {"user": user}


@router.post("/logout")
async def logout(request: Request, response: Response, db=Depends(get_db)):
    token = cookie_token(request)
    if token:
        db.execute("DELETE FROM sessions WHERE digest = ?", (hash_token(token),))
        db.commit()
    clear_session_cookie(response, request)
    return {"ok": True}


@router.get("/session")
async def session(user=Depends(current_user)):
    return {"user": user, "mode": "local"}


# ---------- media ----------

@router.get("/media/{image_id}")
async def media(image_id: str, request: Request, db=Depends(get_db), user=Depends(current_user)):
    if not re.fullmatch(r"[\da-f-]{36}", image_id):
        missing()
    parent = db.execute(
        """SELECT owner_id, status FROM listings, json_each(listings.photos)
           WHERE json_each.value = ?""", (image_id,)
    ).fetchone()
    if not parent or (parent["status"] != "published"
                      and parent["owner_id"] != (user["id"] if user else None)
                      and not is_staff(user)):
        missing()
    path = UPLOADS / image_id
    if not path.exists():
        missing()
    raw = path.read_bytes()
    split = raw.index(b"\n")
    content_type = raw[:split].decode()
    body = raw[split + 1:]
    return Response(body, media_type=content_type,
                    headers={"Cache-Control": "private, no-store",
                             "X-Content-Type-Options": "nosniff"})


# ---------- listings ----------

async def save_listing(request: Request, db, viewer: dict, listing_id: str | None):
    length = request.headers.get("content-length")
    if length and int(length) > MAX_BODY:
        fail(413, "Слишком большой запрос.")
    try:
        form = await request.form()
    except Exception:
        fail(400, "Не удалось прочитать данные объявления.")

    title = value(form.get("title"), "Название", 4, 90)
    type_ = value(form.get("type"), "Тип помещения", 3, 30)
    if type_ not in TYPES:
        fail(400, "Выберите тип помещения из списка.")
    city = value(form.get("city"), "Город", 2, 60)
    address = value(form.get("address"), "Адрес", 5, 150)
    phone = value(form.get("phone"), "Телефон", 7, 25)
    if not re.match(r"^\+?[\d\s()\-]+$", phone) or not re.match(r"^\d{7,15}$", re.sub(r"\D", "", phone)):
        fail(400, "Укажите действительный номер телефона.")
    price = integer(form.get("price"), "Цена за час", 1, 1000000)
    capacity = integer(form.get("capacity"), "Вместимость", 1, 500)
    area = integer(form.get("area"), "Площадь", 1, 10000)
    description = value(form.get("description"), "Описание", 20, 2500)
    amenities_raw = form.get("amenities") if isinstance(form.get("amenities"), str) else ""
    if len(amenities_raw) > 240:
        fail(400, "Оснащение — от 0 до 240 символов.")
    amenities = json.dumps(list(dict.fromkeys(
        item.strip() for item in amenities_raw.split(",") if item.strip()
    ))[:12], ensure_ascii=False)

    old = db.execute("SELECT * FROM listings WHERE id = ?", (listing_id,)).fetchone() if listing_id else None
    if listing_id and (not old or old["owner_id"] != viewer["id"]):
        missing()
    previous = json.loads(old["photos"]) if old else []
    keep = [item for item in form.getlist("keep") if item in previous]
    if len(set(keep)) != len(keep):
        fail(400, "Добавьте от 1 до 6 фотографий.")

    uploads = []
    for item in form.getlist("photos"):
        if not isinstance(item, FormUpload) or not item.filename:
            continue
        data = await item.read(MAX_IMAGE + 1)
        if len(data) > MAX_IMAGE:
            fail(400, "Размер каждой фотографии должен быть до 3 МБ.")
        if data:
            uploads.append({"id": new_id(), "bytes": data, "type": image_type(data)})

    if len(keep) + len(uploads) < 1 or len(keep) + len(uploads) > MAX_PHOTOS:
        fail(400, "Добавьте от 1 до 6 фотографий.")

    fields = [title, type_, city, address, phone, price, capacity, area,
              description, amenities, json.dumps(keep + [u["id"] for u in uploads])]
    now = int(time.time() * 1000)
    new_listing_id = listing_id or new_id()
    try:
        for image in uploads:
            media_put(image["id"], image["bytes"], image["type"])
        if old:
            version = integer(form.get("version"), "Версия объявления", 1, 10000000)
            cursor = db.execute(
                """UPDATE listings SET title=?, type=?, city=?, address=?, phone=?,
                   price=?, capacity=?, area=?, description=?, amenities=?, photos=?,
                   status='pending', moderator_note='', updated=?, version=version+1
                   WHERE id=? AND owner_id=? AND version=?""",
                (*fields, now, listing_id, viewer["id"], version),
            )
            if cursor.rowcount == 0:
                fail(409, "Объявление изменилось. Обновите страницу и повторите действие.")
        else:
            db.execute(
                """INSERT INTO listings (id, owner_id, title, type, city, address, phone,
                   price, capacity, area, description, amenities, photos, status, created, updated)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)""",
                (new_listing_id, viewer["id"], *fields, now, now),
            )
        db.commit()
    except Exception:
        db.rollback()
        for image in uploads:
            media_delete(image["id"])
        raise
    for image_id in previous:
        if image_id not in keep:
            media_delete(image_id)
    return JSONResponse({"id": new_listing_id}, status_code=200 if old else 201)


@router.get("/listings")
async def list_listings(db=Depends(get_db), user=Depends(current_user)):
    rows = db.execute(
        f"{DETAIL_QUERY} WHERE l.status='published' ORDER BY l.updated DESC"
    ).fetchall()
    return [listing(row, user) for row in rows] + demo_listings()


@router.post("/listings")
async def create_listing(request: Request, db=Depends(get_db), user=Depends(require_user)):
    return await save_listing(request, db, user, None)


@router.put("/listings/{listing_id}")
async def update_listing(listing_id: str, request: Request, db=Depends(get_db), user=Depends(require_user)):
    return await save_listing(request, db, user, listing_id)


@router.get("/listings/{listing_id}")
async def listing_detail(listing_id: str, db=Depends(get_db), user=Depends(current_user)):
    sample = next((item for item in demo_listings() if item["id"] == listing_id), None)
    if sample:
        return sample
    row = db.execute(f"{DETAIL_QUERY} WHERE l.id = ?", (listing_id,)).fetchone()
    if not row or (row["status"] != "published"
                   and row["owner_id"] != (user["id"] if user else None)
                   and not is_staff(user)):
        missing()
    reviews = db.execute(
        """SELECT u.name, r.body, r.rating, r.created, r.author_id = ? AS own
           FROM reviews r JOIN users u ON u.id = r.author_id
           WHERE r.listing_id = ? ORDER BY r.created DESC""",
        (user["id"] if user else "", listing_id),
    ).fetchall()
    result = listing(row, user, with_phone=bool(user))
    result["reviews"] = [
        {"name": r["name"], "body": r["body"], "rating": r["rating"],
         "created": r["created"], "own": bool(r["own"])} for r in reviews
    ]
    return result


@router.post("/listings/{listing_id}/delete")
async def delete_listing(listing_id: str, request: Request, db=Depends(get_db), user=Depends(require_user)):
    if user["role"] != "admin":
        denied()
    data = await read_json(request)
    comment = value(data.get("comment"), "Комментарий", 5, 500)
    row = db.execute("SELECT photos, owner_id, title FROM listings WHERE id = ?", (listing_id,)).fetchone()
    if not row:
        missing()
    for image_id in json.loads(row["photos"]):
        media_delete(image_id)
    db.execute("DELETE FROM reviews WHERE listing_id = ?", (listing_id,))
    db.execute(
        "DELETE FROM messages WHERE thread_id IN (SELECT id FROM threads WHERE listing_id = ?)",
        (listing_id,),
    )
    db.execute("DELETE FROM threads WHERE listing_id = ?", (listing_id,))
    db.execute("DELETE FROM listings WHERE id = ?", (listing_id,))
    notify(db, row["owner_id"], "deleted",
           f"Объявление «{row['title']}» удалено администратором: {comment}", "/account")
    db.commit()
    return {"ok": True}


@router.post("/listings/{listing_id}/reviews")
async def add_review(listing_id: str, request: Request, db=Depends(get_db), user=Depends(require_user)):
    data = await read_json(request)
    body = value(data.get("body"), "Отзыв", 5, 1500)
    rating = integer(data.get("rating"), "Оценка", 1, 5)
    now = int(time.time() * 1000)
    cursor = db.execute(
        """INSERT INTO reviews (listing_id, author_id, rating, body, created)
           SELECT id, ?, ?, ?, ? FROM listings
           WHERE id = ? AND status = 'published' AND owner_id != ?
           ON CONFLICT(listing_id, author_id) DO UPDATE SET
             rating = excluded.rating, body = excluded.body, created = excluded.created""",
        (user["id"], rating, body, now, listing_id, user["id"]),
    )
    db.commit()
    if cursor.rowcount == 0:
        fail(403, "Отзыв можно оставить к опубликованному объявлению другого владельца.")
    owner = db.execute("SELECT owner_id, title FROM listings WHERE id = ?", (listing_id,)).fetchone()
    if owner:
        notify(db, owner["owner_id"], "review",
               f"Новый отзыв к объявлению «{owner['title']}»", f"/rooms/{listing_id}#reviews")
        db.commit()
    return JSONResponse({"ok": True}, status_code=201)


@router.post("/listings/{listing_id}/contact")
async def open_thread(listing_id: str, db=Depends(get_db), user=Depends(require_user)):
    row = db.execute(
        "SELECT owner_id FROM listings WHERE id = ? AND status = 'published'", (listing_id,)
    ).fetchone()
    if not row:
        missing()
    if row["owner_id"] == user["id"]:
        fail(400, "Это ваше объявление.")
    db.execute(
        """INSERT INTO threads (id, listing_id, guest_id, created) VALUES (?, ?, ?, ?)
           ON CONFLICT(listing_id, guest_id) DO NOTHING""",
        (new_id(), listing_id, user["id"], int(time.time() * 1000)),
    )
    thread = db.execute(
        "SELECT id FROM threads WHERE listing_id = ? AND guest_id = ?", (listing_id, user["id"])
    ).fetchone()
    db.commit()
    return JSONResponse({"id": thread["id"]}, status_code=201)


# ---------- account ----------

@router.get("/mine")
async def mine(db=Depends(get_db), user=Depends(require_user)):
    rows = db.execute(
        f"{DETAIL_QUERY} WHERE l.owner_id = ? ORDER BY l.updated DESC", (user["id"],)
    ).fetchall()
    return [listing(row, user, with_phone=True) for row in rows]


@router.get("/threads")
async def threads(db=Depends(get_db), user=Depends(require_user)):
    rows = db.execute(
        f"{THREADS_QUERY} ORDER BY COALESCE((SELECT MAX(created) FROM messages WHERE thread_id = t.id), t.created) DESC",
        (user["id"], user["id"], user["id"]),
    ).fetchall()
    return [dict(row) for row in rows]


@router.get("/threads/{thread_id}")
@router.post("/threads/{thread_id}")
async def thread_detail(thread_id: str, request: Request, db=Depends(get_db), user=Depends(require_user)):
    row = db.execute(
        f"{THREADS_QUERY} AND t.id = ?",
        (user["id"], user["id"], user["id"], thread_id),
    ).fetchone()
    if not row:
        missing()
    thread = dict(row)
    if request.method == "POST":
        data = await read_json(request)
        body = value(data.get("body"), "Сообщение", 1, 3000)
        db.execute(
            "INSERT INTO messages (thread_id, author_id, body, created) VALUES (?, ?, ?, ?)",
            (thread_id, user["id"], body, int(time.time() * 1000)),
        )
        context = db.execute(
            """SELECT t.guest_id, l.owner_id, l.title FROM threads t
               JOIN listings l ON l.id = t.listing_id WHERE t.id = ?""",
            (thread_id,),
        ).fetchone()
        if context:
            recipient = context["guest_id"] if user["id"] == context["owner_id"] else context["owner_id"]
            notify(db, recipient, "message",
                   f"Новое сообщение по объявлению «{context['title']}»",
                   f"/account/chat/{thread_id}")
        db.commit()
        return {"ok": True}
    messages = db.execute(
        """SELECT m.id, m.body, m.created, u.name, m.author_id = ? AS own
           FROM messages m JOIN users u ON m.author_id = u.id
           WHERE m.thread_id = ? ORDER BY m.id DESC LIMIT 200""",
        (user["id"], thread_id),
    ).fetchall()
    thread["messages"] = [
        {"id": m["id"], "body": m["body"], "created": m["created"],
         "name": m["name"], "own": bool(m["own"])} for m in reversed(messages)
    ]
    return thread


# ---------- notifications ----------

@router.get("/notifications")
async def notifications(db=Depends(get_db), user=Depends(require_user)):
    rows = db.execute(
        """SELECT id, kind, text, link, read, created FROM notifications
           WHERE user_id = ? ORDER BY created DESC LIMIT 50""",
        (user["id"],),
    ).fetchall()
    unread = db.execute(
        "SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND read = 0", (user["id"],)
    ).fetchone()["n"]
    return {
        "unread": unread,
        "items": [
            {"id": r["id"], "kind": r["kind"], "text": r["text"], "link": r["link"],
             "read": bool(r["read"]), "created": r["created"]} for r in rows
        ],
    }


@router.post("/notifications/read")
async def notifications_read(db=Depends(get_db), user=Depends(require_user)):
    db.execute("UPDATE notifications SET read = 1 WHERE user_id = ?", (user["id"],))
    db.commit()
    return {"ok": True}


# ---------- moderation & users ----------

@router.get("/moderation")
async def moderation(db=Depends(get_db), user=Depends(require_user)):
    if not is_staff(user):
        denied()
    rows = db.execute(
        f"{DETAIL_QUERY} WHERE l.status = 'pending' ORDER BY l.updated"
    ).fetchall()
    return [listing(row, user, with_phone=True) for row in rows]


@router.post("/moderation/{listing_id}")
async def moderate(listing_id: str, request: Request, db=Depends(get_db), user=Depends(require_user)):
    if not is_staff(user):
        denied()
    data = await read_json(request)
    status = data.get("status")
    if status not in ("published", "changes"):
        fail(400, "Выберите решение модерации.")
    note = value(data.get("note"), "Причина возврата", 5, 500) if status == "changes" else ""
    version = integer(data.get("version"), "Версия объявления", 1, 10000000)
    target = db.execute("SELECT owner_id, title FROM listings WHERE id = ?", (listing_id,)).fetchone()
    cursor = db.execute(
        """UPDATE listings SET status = ?, moderator_note = ?, updated = ?, version = version + 1
           WHERE id = ? AND status = 'pending' AND version = ? AND EXISTS
           (SELECT 1 FROM users WHERE id = ? AND role IN ('admin', 'moderator'))""",
        (status, note, int(time.time() * 1000), listing_id, version, user["id"]),
    )
    db.commit()
    if cursor.rowcount == 0:
        fail(409, "Объявление уже изменено или недоступно вам для проверки.")
    if target:
        if status == "published":
            notify(db, target["owner_id"], "published",
                   f"Объявление «{target['title']}» опубликовано", f"/rooms/{listing_id}")
        else:
            notify(db, target["owner_id"], "changes",
                   f"Объявление «{target['title']}» возвращено на доработку: {note}", "/account")
        db.commit()
    return {"ok": True}


@router.get("/users")
async def users(db=Depends(get_db), user=Depends(require_user)):
    if user["role"] != "admin":
        denied()
    rows = db.execute("SELECT id, name, email, role FROM users ORDER BY name, email").fetchall()
    return [dict(row) for row in rows]


@router.post("/users/{user_id}")
async def set_role(user_id: str, request: Request, db=Depends(get_db), user=Depends(require_user)):
    if user["role"] != "admin":
        denied()
    data = await read_json(request)
    role = data.get("role")
    if role not in ("user", "moderator"):
        fail(400, "Выберите допустимую роль.")
    cursor = db.execute(
        "UPDATE users SET role = ? WHERE id = ? AND role != 'admin'", (role, user_id)
    )
    db.commit()
    if cursor.rowcount == 0:
        missing()
    return {"ok": True}


# ---------- CSRF / origin guard ----------

@router.api_route("/{path:path}", methods=["GET", "HEAD"])
async def not_found(path: str):
    missing()
