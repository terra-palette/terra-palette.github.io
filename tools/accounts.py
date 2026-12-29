"""Terra Palette account service. Public WSGI entry point serves only reviewed DEMO files.
Local CLI always binds to loopback. Uses the Python standard library.
"""
import argparse
from contextlib import closing
import hashlib
import hmac
from http import HTTPStatus
from http.cookies import CookieError, SimpleCookie
import json
import os
from pathlib import Path
import re
import secrets
from socketserver import ThreadingMixIn
import sqlite3
import threading
import time
from urllib.parse import urlsplit
import webbrowser
from wsgiref.simple_server import make_server, WSGIRequestHandler, WSGIServer

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "docs"
PUBLIC = ("preview.html style.css logo.svg catalog.js colors.js encounter.js emblems.js "
          "progress.js account.js account.css reveal.css reveal.js app.js poster.js").split()
PUBLIC += ["examples/" + name + ".svg" for name in ("bay", "bloom", "dusk", "forest", "metro")]
TYPES = {".html": "text/html", ".js": "text/javascript", ".css": "text/css",
         ".svg": "image/svg+xml", ".webp": "image/webp"}
LIMIT = 2 * 1024 * 1024
LIFETIME = 7 * 86400
SETTINGS = {"effects", "pins"}
ID = re.compile(r"[a-zA-Z0-9_-]{1,96}")
HASH_SLOTS = threading.BoundedSemaphore(2)
SCHEMA = """
CREATE TABLE IF NOT EXISTS accounts(
 uid TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, salt BLOB NOT NULL, digest BLOB NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(
 token TEXT PRIMARY KEY, uid TEXT NOT NULL REFERENCES accounts(uid) ON DELETE CASCADE, expiry INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS idx_sessions ON sessions(expiry);
CREATE TABLE IF NOT EXISTS books(
 uid TEXT REFERENCES accounts(uid) ON DELETE CASCADE, library TEXT,
 revision INTEGER NOT NULL, content TEXT NOT NULL, PRIMARY KEY(uid,library));
CREATE TABLE IF NOT EXISTS limits(bucket TEXT PRIMARY KEY, hits INTEGER NOT NULL, until_ts INTEGER NOT NULL);
"""


class Problem(Exception):
    def __init__(self, status, message):
        self.status, self.message = status, message


def check(ok, message="请求格式不正确", status=400):
    if not ok:
        raise Problem(status, message)


def digest(password, salt):
    check(HASH_SLOTS.acquire(blocking=False), "正在处理其他登录，请稍后重试", 429)
    try:
        return hashlib.scrypt(password.encode(), salt=salt, n=2**17, r=8, p=1,
                              maxmem=192*1024*1024, dklen=32)
    finally:
        HASH_SLOTS.release()


VALID_FLAGS = frozenset((1, 3, 4, 5, 7, 9, 11, 13, 15))
MAX_TS = 4102444800000


def valid_rows(rows):
    check(type(rows) is list and len(rows) <= 4096)
    used = set()
    for r in rows:
        check(type(r) is list and len(r) == 5)
        name, skin, first, last, flags = r
        check(all(type(s) is str and ID.fullmatch(s) for s in (name, skin)))
        check((name, skin) not in used)
        used.add((name, skin))
        check(type(first) is type(last) is int and 0 < first <= last <= MAX_TS)
        check(type(flags) is int and flags in VALID_FLAGS)


def valid_multi(events):
    check(type(events) is list and len(events) <= 64)
    for e in events:
        check(type(e) is list and len(e) == 3)
        at, total, keys = e
        check(type(at) is int and 0 < at <= MAX_TS)
        check(type(total) is int and 2 <= total <= 4096)
        check(type(keys) is list and 2 <= len(keys) <= 12 and len(keys) <= total)
        seen = set()
        for k in keys:
            check(type(k) is str and ID.fullmatch(k) and k not in seen)
            seen.add(k)


def merge_multi(a, b):
    items = {}
    for e in (*(a or []), *(b or [])):
        sig = ",".join(e[2])
        key = (e[0], sig)
        old = items.get(key)
        if not old or e[1] > old[1]:
            items[key] = [e[0], e[1], list(e[2])]
    ordered = sorted(items.values(), key=lambda x: (-x[0], ",".join(x[2])))
    return ordered[:64]


def merge(book, payload):
    keys = set(payload)
    check(keys in ({"uid", "library", "rev", "records", "settings"},
                   {"uid", "library", "rev", "records", "settings", "multi"}))
    check(type(payload["rev"]) is int and payload["rev"] >= 0)
    delta = payload["settings"]
    check(type(delta) is dict and delta.keys() <= SETTINGS and all(type(v) is bool for v in delta.values()))
    valid_rows(payload["records"])
    incoming_multi = payload.get("multi", [])
    if "multi" in payload:
        valid_multi(incoming_multi)
    rows = {tuple(r[:2]): r for r in book["records"]}
    for r in payload["records"]:
        key = tuple(r[:2])
        old = rows.get(key, r)
        rows[key] = [*key, min(old[2], r[2]), max(old[3], r[3]), old[4] | r[4]]
    check(len(rows) <= 4096, "记录过多，请导出本机备份")
    book["records"] = [rows[k] for k in sorted(rows)]
    if book.get("multi") or incoming_multi:
        merged_events = merge_multi(book.get("multi"), incoming_multi)
        if merged_events:
            book["multi"] = merged_events
        else:
            book.pop("multi", None)
    # Only explicitly changed fields are sent. Last accepted edit wins per field.
    book["settings"].update(delta)


def throttle(db, key, limit, now):
    bucket = hashlib.sha256(key.encode()).hexdigest()
    db.execute("DELETE FROM limits WHERE until_ts<=?", (now,))
    db.execute("INSERT INTO limits VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1",
               (bucket, now + 600))
    hits, = db.execute("SELECT hits FROM limits WHERE bucket=?", (bucket,)).fetchone()
    check(hits <= limit, "尝试次数过多，稍后再试", 429)


class AccountService:
    def __init__(self, database, origin, overlay=None):
        url = urlsplit(origin)
        self.secure = url.scheme == "https"
        check((self.secure and re.fullmatch(r"https://[a-z0-9.-]+(?::[0-9]+)?", origin)) or
              re.fullmatch(r"http://127\.0\.0\.1:[0-9]+", origin), "需要明确的 HTTPS 来源或本机回环地址")
        check(not (self.secure and overlay), "公开服务仅允许演示素材")
        self.origin, self.host = origin, url.netloc
        self.cookie = "__Host-terrapalette" if self.secure else "tp_local_" + str(url.port)
        self.library = "local" if overlay else "demo"
        self.database = Path(database).resolve()
        check(not self.database.is_relative_to(ROOT), "请将数据库放在仓库外")
        self.database.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
        with closing(self.connect()) as db:
            db.executescript(SCHEMA)
        if os.name == "posix":
            self.database.chmod(0o600)
        self.files = {"/"+s: WEB/s for s in PUBLIC if (WEB/s).resolve().is_relative_to(WEB)}
        self.files["/"] = self.files["/index.html"] = self.files.pop("/preview.html")
        self.catalog = None
        if overlay:
            self.catalog, files, _, _ = overlay
            self.files.update(files)

    def connect(self):
        db = sqlite3.connect(self.database, timeout=5, isolation_level=None)
        db.execute("PRAGMA foreign_keys=ON")
        return db

    def set_cookie(self, token):
        value = f"{self.cookie}={token}; Path=/; HttpOnly; SameSite=Strict; Max-Age={LIFETIME if token else 0}"
        return ("Set-Cookie", value + ("; Secure" if self.secure else ""))

    def api(self, env, path, headers):
        check(env["REQUEST_METHOD"] == "POST", "仅接受 POST", 405)
        check(env.get("HTTP_ORIGIN") == self.origin, "请从本站访问", 403)
        check(env.get("CONTENT_TYPE", "").split(";")[0].lower() == "application/json")
        size = int(env.get("CONTENT_LENGTH") or 0)
        check(0 < size <= (LIMIT if path == "sync" else 2048), "请求大小异常", 413)
        payload = json.loads(env["wsgi.input"].read(size).decode())
        check(type(payload) is dict)
        jar = SimpleCookie()
        jar.load(env.get("HTTP_COOKIE", ""))
        raw = jar[self.cookie].value if self.cookie in jar else ""
        token = hashlib.sha256(raw.encode()).hexdigest()
        now = int(time.time())
        with closing(self.connect()) as db:
            if path in ("login", "register"):
                check(set(payload) == {"name", "password"})
                name, password = payload["name"], payload["password"]
                check(type(name) is str and re.fullmatch(r"[A-Za-z0-9_-]{3,24}", name),
                      "用户名需为 3–24 位英文字母、数字、下划线或短横线")
                name = name.lower()
                check(type(password) is str and 15 <= len(password) <= 128, "密码需为 15–128 个字符")
                peer = env.get("REMOTE_ADDR") or "loopback"
                throttle(db, "host:"+peer, 36, now)
                throttle(db, "name:"+name, 12, now)
                if path == "register":
                    throttle(db, "register:"+peer, 8, now)
                old = db.execute("SELECT uid,salt,digest FROM accounts WHERE name=?", (name,)).fetchone()
                salt = old[1] if old and path == "login" else secrets.token_bytes(16)
                hashed = digest(password, salt)
                db.execute("BEGIN IMMEDIATE")
                if path == "register":
                    uid = secrets.token_hex(16)
                    try:
                        db.execute("INSERT INTO accounts VALUES(?,?,?,?)", (uid, name, salt, hashed))
                    except sqlite3.IntegrityError:
                        raise Problem(409, "无法注册，请换一个用户名或直接登录") from None
                else:
                    check(old and hmac.compare_digest(hashed, old[2]), "用户名或密码不正确", 401)
                    uid = old[0]
                fresh = secrets.token_urlsafe(32)
                db.execute("DELETE FROM sessions WHERE token=? OR expiry<=?", (token, now))
                db.execute("INSERT INTO sessions VALUES(?,?,?)",
                           (hashlib.sha256(fresh.encode()).hexdigest(), uid, now+LIFETIME))
                headers.append(self.set_cookie(fresh))
            else:
                check(path in ("logout", "session", "sync", "erase"), "找不到接口", 404)
                if path == "erase":
                    check(set(payload) == {"uid", "password"})
                    password = payload["password"]
                    check(type(password) is str and 1 <= len(password) <= 256, "请输入密码")
                    row = db.execute("SELECT s.uid,a.name,a.salt,a.digest FROM sessions s "
                                     "JOIN accounts a ON a.uid=s.uid WHERE token=? AND expiry>?",
                                     (token, now)).fetchone()
                    check(row, "登录已失效，请重新登录", 401)
                    uid, name, salt, saved_digest = row
                    check(payload.get("uid") == uid, "账号已切换，请刷新页面", 409)
                    peer = env.get("REMOTE_ADDR") or "loopback"
                    throttle(db, "erase:" + peer, 12, now)
                    throttle(db, "name:" + name, 12, now)
                    # Verify password outside the write transaction before deleting anything.
                    hashed = digest(password, salt)
                    check(hmac.compare_digest(hashed, saved_digest), "密码不正确", 401)
                    db.execute("BEGIN IMMEDIATE")
                    still = db.execute("SELECT 1 FROM sessions WHERE token=? AND expiry>?",
                                       (token, now)).fetchone()
                    check(still, "登录已失效，请重新登录", 401)
                    db.execute("DELETE FROM accounts WHERE uid=?", (uid,))
                    db.commit()
                    headers.append(self.set_cookie(""))
                    return {"ok": True}
                db.execute("BEGIN IMMEDIATE")
                row = db.execute("SELECT s.uid,a.name FROM sessions s JOIN accounts a ON a.uid=s.uid "
                                 "WHERE token=? AND expiry>?", (token, now)).fetchone()
                if not row and path in ("session", "logout"):
                    return {"uid": None}
                check(row, "登录已失效，请重新登录", 401)
                uid, name = row
                if path == "session":
                    check(not payload)
                else:
                    check(payload.get("uid") == uid, "账号已切换，请刷新页面", 409)
                if path == "logout":
                    check(set(payload) == {"uid"})
                    db.execute("DELETE FROM sessions WHERE token=?", (token,))
                    db.commit()
                    headers.append(self.set_cookie(""))
                    return {"uid": None}
            pair = (uid, self.library)
            record = db.execute("SELECT revision,content FROM books WHERE uid=? AND library=?", pair).fetchone()
            rev = record[0] if record else 0
            book = json.loads(record[1]) if record else {
                "format": "terra-progress-1", "library": self.library,
                "records": [], "settings": {"pins": True, "effects": True}}
            if path == "sync":
                check(payload.get("library") == self.library, "色库已切换，请刷新页面")
                check(type(payload.get("rev")) is int and payload["rev"] <= rev)
                merge(book, payload)
                content = json.dumps(book, separators=(",", ":"))
                if not record or content != record[1]:
                    rev += 1
                    db.execute("INSERT OR REPLACE INTO books VALUES(?,?,?,?)", (*pair, rev, content))
            db.commit()
            return {"uid": uid, "name": name, "book": book, "rev": rev}

    def __call__(self, env, respond):
        headers = [("Cache-Control", "no-store"), ("X-Content-Type-Options", "nosniff"),
                   ("Referrer-Policy", "no-referrer"), ("X-Frame-Options", "DENY"),
                   ("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
                    "img-src 'self' data: blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'")]
        code, mime = 200, "application/json"
        try:
            check(env.get("HTTP_HOST") == self.host, "访问地址不匹配", 403)
            path = env.get("PATH_INFO", "/")
            if path.startswith("/tp/"):
                result = self.api(env, path[4:], headers)
                body = json.dumps(result, separators=(",", ":")).encode()
            else:
                check(env["REQUEST_METHOD"] in ("GET", "HEAD") and path in self.files, "找不到页面", 404)
                file = self.files[path]
                mime = TYPES[file.suffix]
                body = self.catalog if self.catalog and path == "/catalog.js" else file.read_bytes()
                if mime == "text/html":
                    body = body.replace(b'<html lang="zh-CN"', b'<html data-accounts="on" lang="zh-CN"', 1)
        except (Problem, ValueError, UnicodeError, RecursionError, CookieError) as e:
            code = e.status if isinstance(e, Problem) else 400
            body = json.dumps({"error": e.message if isinstance(e, Problem) else "请求无法读取"}).encode()
        except (sqlite3.Error, OSError):
            code, body = 503, b'{"error":"Service unavailable"}'
        if code >= 400:
            headers = [h for h in headers if h[0] != "Set-Cookie"]
        respond(f"{code} {HTTPStatus(code).phrase}", headers + [
            ("Content-Type", mime + ("; charset=utf-8" if not mime.startswith("image/") else "")),
            ("Content-Length", str(len(body)))])
        return [b"" if env["REQUEST_METHOD"] == "HEAD" else body]


def hosted():
    """Production WSGI factory. No CLI flags or LOCAL overlays are consulted."""
    origin = os.environ["TP_ORIGIN"]
    if not origin.startswith("https://") or not Path(os.environ["TP_DB"]).is_absolute():
        raise ValueError("TP_ORIGIN must use HTTPS and TP_DB must be absolute")
    return AccountService(os.environ["TP_DB"], origin)


class LoopbackServer(ThreadingMixIn, WSGIServer):
    # Browsers preconnect and fetch a page's assets in parallel on each device.
    request_queue_size = 64
    daemon_threads = True


class Quiet(WSGIRequestHandler):
    timeout = 15

    def log_message(self, *args):
        pass


def main():
    parser = argparse.ArgumentParser(description="Local account preview (DEMO by default)")
    parser.add_argument("--local", action="store_true", help="explicitly use private catalog on loopback only")
    parser.add_argument("--port", type=int, default=8742)
    parser.add_argument("--no-browser", action="store_true")
    parser.add_argument("--database", type=Path, default=Path.home()/".terra-palette"/"profiles.sqlite3")
    args = parser.parse_args()
    overlay = None
    if args.local:
        from preview import load_catalog, CATALOG
        overlay = load_catalog(CATALOG)
    with make_server("127.0.0.1", args.port, None, server_class=LoopbackServer, handler_class=Quiet) as server:
        origin = f"http://127.0.0.1:{server.server_port}"
        server.set_app(AccountService(args.database, origin, overlay))
        print("Terra Palette | account preview | " + ("LOCAL" if overlay else "DEMO"), flush=True)
        print(origin+"/   Press Ctrl+C to stop.", flush=True)
        if not args.no_browser:
            webbrowser.open(origin+"/")
        server.serve_forever()


if __name__ == "__main__":
    main()
