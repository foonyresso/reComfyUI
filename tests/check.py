"""Checks the desktop window on this system: python tests/check.py (steals the keyboard for a few seconds)."""
import http.server
import os
import subprocess
import sys
import threading

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "desktop"))
import launch  # noqa: E402

results = []


def note(line):
    print(line, flush=True)
    results.append(line)


def drive(program, expected, *extra):
    done = subprocess.run([program, os.path.join(ROOT, "tests"), *extra], stdout=subprocess.PIPE,
                          stderr=subprocess.STDOUT, text=True, encoding="utf-8", errors="replace", timeout=150)
    print(done.stdout, flush=True)
    found = [line[7:] for line in done.stdout.splitlines() if line.startswith("RESULT ")]
    for line in found or ["FAIL the window did not start: " + done.stdout.strip()[-600:].replace("\n", " | ")]:
        note(line)
    if len(found) != expected or done.returncode:
        note(f"FAIL {len(found)} of {expected} results, exit code {done.returncode}")


def launcher():
    """Starts the window the way a user does and waits until it asks ComfyUI for the page."""
    opened = threading.Event()

    class Stub(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            self.send_response(200)
            self.send_header("Content-Type", "text/html")
            self.end_headers()
            self.wfile.write(b"<title>stub</title>")
            if "reComfyUIWindow" in self.headers.get("User-Agent", ""):
                opened.set()

        def log_message(self, *args):
            pass

    server = http.server.ThreadingHTTPServer(("127.0.0.1", 8198), Stub)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    script = ["cmd", "/c", "reComfyUI.bat"] if os.name == "nt" else ["./reComfyUI.sh"]
    subprocess.run([*script, "--comfy-url=http://127.0.0.1:8198"], cwd=ROOT, stdin=subprocess.DEVNULL, timeout=60)
    name = os.path.basename(script[-1])
    note(f"ok {name} opens the window" if opened.wait(30) else f"FAIL {name} does not open the window")


program = launch.install()
drive(program, 8)
drive(program, 3, "--control")
launcher()
bad = any(line.startswith("FAIL") for line in results)
if os.environ.get("GITHUB_ACTIONS"):
    text = "\n".join(results).replace("%", "%25").replace("\n", "%0A")
    print(f"::{'error' if bad else 'notice'} title=reComfyUI window on {launch.target()}::{text}")
sys.exit(bad)
