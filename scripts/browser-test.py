"""Run browser-check.cjs against a dedicated in-memory server, without using port 8080."""
import json
import os
from pathlib import Path
import socket
import subprocess
import tempfile
import time
from urllib.request import build_opener, ProxyHandler


def run():
    root = Path(__file__).resolve().parents[1]
    jar = root / "target" / "foodrescue.jar"
    if not jar.is_file():
        raise FileNotFoundError("Build target/foodrescue.jar before running the UI checks.")
    work = root / "work"
    work.mkdir(exist_ok=True)
    browser = build_opener(ProxyHandler({}))
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    url = f"http://127.0.0.1:{port}"
    with tempfile.TemporaryDirectory(dir=work) as directory, (work / "browser-server.log").open("w") as log:
        app = subprocess.Popen([
            "java", "-jar", str(jar), f"--server.port={port}", "--server.address=127.0.0.1",
            "--foodrescue.demo=true", "--spring.datasource.url=jdbc:h2:mem:browser;DB_CLOSE_DELAY=-1",
            "--spring.datasource.username=sa", "--spring.datasource.password=",
        ], cwd=directory, stdout=log, stderr=subprocess.STDOUT)
        try:
            deadline = time.monotonic() + 120
            while time.monotonic() < deadline:
                if app.poll() is not None:
                    raise RuntimeError("Server failed. Inspect work/browser-server.log")
                try:
                    with browser.open(url + "/api/state", timeout=5) as response:
                        if json.load(response)["batches"]:
                            break
                except OSError:
                    pass
                time.sleep(.4)
            else:
                raise TimeoutError("Server failed to start. Inspect work/browser-server.log")
            env = dict(os.environ, BASE_URL=url, FOODRESCUE_E2E="isolated")
            subprocess.run(["node", "scripts/browser-check.cjs"], cwd=root, env=env, check=True, timeout=210)
        finally:
            app.terminate()
            app.wait(timeout=20)


if __name__ == "__main__":
    run()
