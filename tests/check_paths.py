"""Fails when a file names a folder that exists only on somebody's computer. See the first rule in CLAUDE.md."""
import os
import re
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIRECT = re.compile(r"(?<![A-Za-z])[A-Za-z]:[\\/]|/Users/|/home/|/Volumes/|/mnt/|[\\/]AppData[\\/]|Program Files")

listed = subprocess.run(["git", "ls-files", "-z", "--cached", "--others", "--exclude-standard"],
                        cwd=ROOT, stdout=subprocess.PIPE, check=True).stdout.decode()
bad = False
for name in filter(None, listed.split("\0")):
    path = os.path.join(ROOT, name)
    if os.path.samefile(path, __file__):
        continue
    with open(path, encoding="utf-8", errors="ignore") as f:
        for number, line in enumerate(f, 1):
            if DIRECT.search(line):
                bad = True
                print(f"{name}:{number}: {line.strip()[:160]}")
print("Direct paths found, use folder_paths or the extension's own folder." if bad else "No direct paths.")
sys.exit(bad)
