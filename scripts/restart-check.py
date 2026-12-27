"""Check file-backed durability in an isolated directory. Requires Python 3.10+ and a built jar."""
import http.cookiejar
import json
from pathlib import Path
import socket
import subprocess
import tempfile
import time
from urllib.request import build_opener, HTTPCookieProcessor, Request, ProxyHandler

root = Path(__file__).resolve().parents[1]
jar = root / "target" / "foodrescue.jar"
assert jar.is_file()
(root / "work").mkdir(exist_ok=True)


def round_trip(directory, expected=None):
    with socket.socket() as port_check:
        port_check.bind(("127.0.0.1", 0))
        port = port_check.getsockname()[1]
    base = f"http://127.0.0.1:{port}/api/"
    browser = build_opener(ProxyHandler({}), HTTPCookieProcessor(http.cookiejar.CookieJar()))

    def state():
        with browser.open(base + "state", timeout=5) as response:
            return json.load(response)

    def post(url, data):
        token = state()["csrfToken"]
        request = Request(base + url, json.dumps(data).encode(),
                          {"Content-Type": "application/json", "X-CSRF-Token": token})
        with browser.open(request, timeout=15) as response:
            return json.load(response)

    with open(root / "work/restart-check.log", "a", encoding="utf-8") as log:
        app = subprocess.Popen(["java", "-jar", str(jar), f"--server.port={port}",
                                "--server.address=127.0.0.1", "--foodrescue.demo=true",
                                "--spring.datasource.url=jdbc:h2:file:./data/test;DB_CLOSE_ON_EXIT=FALSE",
                                "--spring.datasource.username=sa", "--spring.datasource.password="],
                               cwd=directory, stdout=log, stderr=subprocess.STDOUT)
        try:
            deadline = time.monotonic() + 120
            while time.monotonic() < deadline:
                if app.poll() is not None:
                    raise RuntimeError("Server failed. Inspect work/restart-check.log")
                try:
                    if state()["batches"]:
                        break
                except OSError:
                    pass
                time.sleep(.4)
            else:
                raise TimeoutError("Server did not start")
            post("login", {"username": "lin", "password": "Rescue123"})
            if expected is None:
                menu = state()["batches"]
                assert len(menu) == 12
                assert len({b["storeId"] for b in menu}) == 5
                bid = next(b["id"] for b in menu if b["title"] == "晚间面包盲盒")
                post("wallet/topup", {"amountCents": 1000})
                post(f"batches/{bid}/reserve", {})
                post("demo/advance", {"minutes": 30})
            for _ in range(80):
                if len(state()["notifications"]) >= 3:
                    break
                time.sleep(.25)
            s = state()
            assert len(s["bookings"]) == 1
            assert sorted(n["type"] for n in s["notifications"]) == ["PICKUP_REMINDER", "RESERVED", "TOPUP"]
            assert s["user"]["balanceCents"] == 310
            row = s["bookings"][0]
            assert row["status"] == "RESERVED" and len(row["pickupCode"]) == 8
            assert all(n["bookingId"] == (None if n["type"] == "TOPUP" else row["id"])
                       for n in s["notifications"])
            assert len(s["batches"]) == 12
            catalog = sorted((b["id"], b["storeId"], b["title"]) for b in s["batches"])
            signature = (row["id"], row["pickupCode"], sorted(n["id"] for n in s["notifications"]), catalog)
            if expected is not None:
                assert expected == signature
                assert next(b for b in s["batches"] if b["id"] == row["batchId"])["available"] == 0
                post("demo/advance", {"minutes": 1})
            time.sleep(1)
            assert len(state()["notifications"]) == 3
            return signature
        finally:
            app.terminate()
            app.wait(timeout=20)


if __name__ == "__main__":
    with tempfile.TemporaryDirectory(dir=root / "work") as directory:
        signature = round_trip(directory)
        round_trip(directory, signature)
    print("PASS restart: same booking, ticket and JMS messages. No duplicate pickup reminders or visible batches.")
