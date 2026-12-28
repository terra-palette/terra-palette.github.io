"""Account contract and isolation tests. Each test uses its own ephemeral DB and port."""
from contextlib import closing
from http.client import HTTPConnection
import json
from pathlib import Path
import secrets
import socket
import subprocess
import tempfile
import threading
import unittest
from wsgiref.simple_server import make_server
from accounts import AccountService, LoopbackServer, Problem, Quiet


class AccountTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.file = Path(tmp.name)/"test.sqlite3"
        self.http = make_server("127.0.0.1", 0, None, server_class=LoopbackServer, handler_class=Quiet)
        self.origin = "http://127.0.0.1:"+str(self.http.server_port)
        self.service = AccountService(self.file, self.origin)
        self.http.set_app(self.service)
        self.addCleanup(self.http.server_close)
        self.addCleanup(self.http.shutdown)
        threading.Thread(target=self.http.serve_forever, kwargs={"poll_interval": .03}, daemon=True).start()
        self.a = {"name": "sample_one", "password": secrets.token_urlsafe(22)}
        self.b = {"name": "sample_two", "password": secrets.token_urlsafe(22)}
        self.cookies = {}

    def call(self, path, data=None, user="a", status=200, headers=None):
        h = {"Origin": self.origin, "Content-Type": "application/json", "Cookie": self.cookies.get(user, "")}
        h.update(headers or {})
        with closing(HTTPConnection("127.0.0.1", self.http.server_port, timeout=10)) as conn:
            conn.request("POST", "/tp/"+path, json.dumps(data or {}).encode(), h)
            res = conn.getresponse()
            body = json.loads(res.read())
            self.assertEqual(res.status, status, body)
            self.assertEqual(res.getheader("Cache-Control"), "no-store")
            cookie = res.getheader("Set-Cookie")
            if cookie:
                self.assertIn("HttpOnly", cookie)
                self.assertIn("SameSite=Strict", cookie)
                self.cookies[user] = cookie.split(";")[0]
            return body

    def get(self, path, status):
        with closing(HTTPConnection("127.0.0.1", self.http.server_port)) as conn:
            conn.request("GET", path)
            res = conn.getresponse()
            self.assertEqual(res.status, status)
            return res.read()

    def test_client_roundtrip(self):
        subprocess.run(["node", "tools/test_sync.cjs", self.origin], check=True,
                       cwd=Path(__file__).resolve().parents[1], timeout=45)

    def test_browser_preconnect_does_not_block_assets(self):
        address = self.http.server_address
        with socket.create_connection(address, timeout=3), closing(HTTPConnection(*address, timeout=3)) as client:
            client.request("GET", "/catalog.js")
            response = client.getresponse()
            self.assertEqual(response.status, 200)
            self.assertIn(b"LOCAL_MODE = false", response.read())

    def test_public_paths(self):
        for page in ("/", "/index.html"):
            html = self.get(page, 200)
            self.assertIn(b'data-accounts="on"', html)
            self.assertIn(b'<script defer src="account.js">', html)
            self.assertNotIn(b'data-build=', html)
        self.get("/preview.html", 404)
        for path in ("/catalog.js", "/account.js", "/progress.js", "/account.css", "/reveal.js", "/reveal.css", "/examples/dusk.svg"):
            self.get(path, 200)
        for path in ("/Terra-Palette-local.json", "/test.sqlite3", "/tools/accounts.py", "/.git/config"):
            self.get(path, 404)
        self.get("/tp/session", 405)
        with self.assertRaises(Problem):
            AccountService(self.file, "https://example.invalid", (b"local", {}, 1, 2))
        with self.assertRaises(Problem):
            AccountService(self.file, "http://example.invalid")
        self.assertIn("Secure", AccountService(self.file, "https://example.invalid").set_cookie("x")[1])

    def test_origin_validation_and_limits(self):
        self.call("session", headers={"Origin": "https://test.invalid"}, status=403)
        self.call("session", headers={"Host": "bad.invalid"}, status=403)
        self.call("login", headers={"Content-Type": "text/plain"}, status=400)
        self.call("login", {"name": "a", "password": "invalid"}, status=400)
        self.call("register", {**self.a, "password": "short"}, status=400)
        self.call("register", {**self.a, "photo": "x"*3000}, status=413)
        self.call("sync", status=401)
        with closing(self.service.connect()) as db:
            from accounts import throttle
            throttle(db, "test", 1, 1000)
            with self.assertRaises(Problem):
                throttle(db, "test", 1, 1001)
            throttle(db, "test", 1, 1601)

    def test_isolation_and_revocation(self):
        self.assertIsNone(self.call("session")["uid"])
        uid = self.call("register", self.a)["uid"]
        self.call("register", {**self.a, "name": "SAMPLE_ONE"}, "b", 409)
        self.call("login", {**self.a, "password": self.b["password"]}, "b", 401)
        self.assertNotEqual(self.call("register", self.b, "b")["uid"], uid)
        self.call("sync", {"uid": uid, "library": "demo", "rev": 0, "records": [], "settings": {}}, "b", 409)
        self.call("logout", {"uid": uid}, "b", 409)
        self.cookies["past"] = self.cookies["a"]
        self.call("logout", {"uid": uid})
        self.assertIsNone(self.call("session", user="past")["uid"])
        self.assertEqual(self.call("login", self.a)["uid"], uid)
        with closing(self.service.connect()) as db:
            self.assertNotIn(self.a["password"].encode(), self.file.read_bytes())
            self.assertNotIn(self.cookies["a"].split("=")[1].encode(), self.file.read_bytes())
            db.execute("UPDATE sessions SET expiry=0 WHERE uid=?", (uid,))
        self.assertIsNone(self.call("session")["uid"])
        self.assertEqual(self.call("session", user="b")["name"], "sample_two")

    def test_two_devices_merge_and_restart(self):
        uid = self.call("register", self.a)["uid"]
        self.assertEqual(self.call("login", self.a, "phone")["uid"], uid)
        self.assertNotEqual(self.cookies["a"], self.cookies["phone"])
        a = {"uid": uid, "library": "demo", "rev": 0, "records": [["op", "v1", 20, 21, 3]], "settings": {"pins": False}}
        b = {**a, "records": [["op", "v1", 18, 55, 4], ["op", "v2", 3, 8, 1]], "settings": {"effects": False}}
        self.assertEqual(self.call("sync", a)["rev"], 1)
        phone = self.call("sync", b, "phone")
        self.assertEqual(phone["book"]["records"], [["op", "v1", 18, 55, 7], ["op", "v2", 3, 8, 1]])
        self.assertEqual(phone["book"]["settings"], {"effects": False, "pins": False})
        self.assertEqual(self.call("sync", b, "phone"), phone)
        self.http.set_app(AccountService(self.file, self.origin))
        self.assertEqual(self.call("session"), phone)
        self.call("logout", {"uid": uid})
        self.assertEqual(self.call("session", user="phone"), phone)

    def test_untrusted_backup_or_sync_cannot_set_identity(self):
        uid = self.call("register", self.a)["uid"]
        good = {"uid": uid, "library": "demo", "rev": 0, "records": [["demo_01", "demo_01_1", 5, 9, 1]], "settings": {}}
        for changes in ({"photo": "no"}, {"library": "local"}, {"records": [[1]]}, {"settings": {"extra": True}},
                        {"records": good["records"]*2}, {"records": [["a", "b", 5, 4, 1]]},
                        {"records": [["a", "b", 5, 9, 2]]}, {"settings": {"pins": 1}},
                        {"records": [["a", "../bad", 5, 6, 1]]}, {"rev": "hi"}, {"rev": 10}):
            self.call("sync", {**good, **changes}, status=400)
        self.assertEqual(self.call("session")["rev"], 0)
        self.assertEqual(self.call("sync", good)["rev"], 1)

    def test_erase_and_multi_sync(self):
        uid_a = self.call("register", self.a)["uid"]
        uid_b = self.call("register", self.b, "b")["uid"]
        ev = [[1000, 3, ["demo_01_0", "demo_02_0", "demo_03_0"]]]
        sync_a = {"uid": uid_a, "library": "demo", "rev": 0,
                  "records": [["demo_01", "demo_01_0", 10, 20, 9]], "settings": {}, "multi": ev}
        res = self.call("sync", sync_a)
        self.assertEqual(res["rev"], 1)
        self.assertEqual(res["book"]["multi"], ev)
        self.call("sync", {"uid": uid_b, "library": "demo", "rev": 0,
                           "records": [["demo_02", "demo_02_0", 10, 20, 1]], "settings": {}}, "b")
        # Wrong password and wrong uid must reject without deleting data.
        self.call("erase", {"uid": uid_a, "password": "wrong-password-15"}, status=401)
        self.call("erase", {"uid": uid_a, "password": self.b["password"]}, "b", status=409)
        self.assertEqual(self.call("session")["uid"], uid_a)
        # Valid password deletes account, sessions and books; user B stays intact.
        self.cookies["past"] = self.cookies["a"]
        self.assertEqual(self.call("erase", {"uid": uid_a, "password": self.a["password"]}), {"ok": True})
        self.assertIsNone(self.call("session", user="past")["uid"])
        self.call("login", self.a, status=401)
        self.assertEqual(self.call("session", user="b")["uid"], uid_b)
        self.assertEqual(len(self.call("session", user="b")["book"]["records"]), 1)
        # Re-registering same username yields clean empty save.
        uid_new = self.call("register", self.a)["uid"]
        self.assertNotEqual(uid_new, uid_a)
        self.assertEqual(self.call("session")["book"]["records"], [])


if __name__ == "__main__":
    unittest.main(verbosity=2)
