"""Opens reComfyUI in its own window. Needs only Python's standard library.

The first start downloads Electron from its official GitHub release into desktop/runtime.
"""
import hashlib
import os
import platform
import shutil
import subprocess
import sys
import tempfile
import urllib.request
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
RUNTIME = os.path.join(HERE, "runtime")
VERSION = "45.8.2"
SHA256 = {  # from SHASUMS256.txt of the release
    "win32-x64": "995589212d0daceb6e37e828dcc565765c343aba9bf2b7acbc4f912c8b1be3b3",
    "win32-arm64": "5d12016a128e277d8f765daccd6102ceae349f526b6f77879fb7b75fe8a55e94",
    "darwin-x64": "5f24b6b10fdc4c40ca1ff4927cc4f7f29a3743f63230a4970d10c282f5b8ab2f",
    "darwin-arm64": "4b70082b29acbb746d1a0d4f20290ca7f988f2c07a29a2082b2b3b88bac79b1e",
    "linux-x64": "fac4e412c83c71d4fe78c098aba46486db84e76e7511bce28dfe914ee2c737a3",
    "linux-arm64": "95495383472fad0dd0ad369db46ec53b59ec74b47ce44efc3f67011b8b31eecc",
}
PROGRAM = {"win32": "electron.exe", "darwin": "Electron.app/Contents/MacOS/Electron", "linux": "electron"}


def target():
    machine = platform.machine().lower()
    name = f"{sys.platform}-{'arm64' if machine in ('arm64', 'aarch64') else 'x64'}"
    if name not in SHA256 or machine not in ("arm64", "aarch64", "amd64", "x86_64"):
        raise SystemExit(f"reComfyUI: no window for this system ({sys.platform}, {machine}). Use the browser.")
    return name


def unpack(archive, folder):
    if sys.platform == "darwin":  # keeps the symlinks inside Electron.app
        subprocess.run(["ditto", "-x", "-k", archive, folder], check=True)
        return
    with zipfile.ZipFile(archive) as z:
        for item in z.infolist():
            path = z.extract(item, folder)
            mode = item.external_attr >> 16 & 0o777
            if mode and os.name == "posix" and not item.is_dir():
                os.chmod(path, mode)


def install(name=None):
    """Returns the path of the Electron program, downloading it when it is not there yet. `name`: for another system
    than this one (guest/archive.py packs the Windows one)."""
    name = name or target()
    folder = os.path.join(RUNTIME, f"{VERSION}-{name}")
    program = os.path.join(folder, *PROGRAM[name.split("-")[0]].split("/"))
    if os.path.isfile(program):
        return program
    url = f"https://github.com/electron/electron/releases/download/v{VERSION}/electron-v{VERSION}-{name}.zip"
    os.makedirs(RUNTIME, exist_ok=True)
    work = tempfile.mkdtemp(prefix="download-", dir=RUNTIME)
    try:
        archive = os.path.join(work, "electron.zip")
        digest, done = hashlib.sha256(), 0
        with urllib.request.urlopen(url, timeout=60) as response, open(archive, "wb") as f:
            total = int(response.headers.get("Content-Length") or 0)
            while chunk := response.read(1 << 20):
                f.write(chunk)
                digest.update(chunk)
                done += len(chunk)
                print(f"\rreComfyUI: downloading the window (first start only) {done >> 20}/{total >> 20} MB", end="", flush=True)
        print()
        if digest.hexdigest() != SHA256[name]:
            raise SystemExit("reComfyUI: the download is damaged, try again.")
        unpacked = os.path.join(work, "electron")
        unpack(archive, unpacked)
        if not os.path.isdir(folder):
            os.replace(unpacked, folder)
        for old in os.listdir(RUNTIME):  # earlier Electron versions, about 350 MB each
            if old.endswith("-" + name) and old != os.path.basename(folder):
                shutil.rmtree(os.path.join(RUNTIME, old), ignore_errors=True)
    finally:
        shutil.rmtree(work, ignore_errors=True)
    return program


def check_sandbox(program):
    """Some Linux systems (Ubuntu 24.04 and newer) let Electron start only after an administrator allows it."""
    helper = os.path.join(os.path.dirname(program), "chrome-sandbox")
    if sys.platform != "linux" or os.stat(helper).st_uid == 0:
        return
    try:
        with open("/proc/sys/kernel/apparmor_restrict_unprivileged_userns") as f:
            blocked = f.read().strip() == "1"
    except OSError:
        return
    if blocked:
        raise SystemExit("reComfyUI: this system blocks the window until you allow it once:\n"
                         f"  sudo chown root '{helper}' && sudo chmod 4755 '{helper}'\n"
                         "The page also works in the browser.")


def main():
    program = install()
    check_sandbox(program)
    env = {k: v for k, v in os.environ.items() if k != "ELECTRON_RUN_AS_NODE"}
    detach = {"creationflags": subprocess.DETACHED_PROCESS} if os.name == "nt" else {"start_new_session": True}
    subprocess.Popen([program, os.path.join(HERE, "app"), *sys.argv[1:]], env=env, close_fds=True,
                     stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, **detach)


if __name__ == "__main__":
    main()
