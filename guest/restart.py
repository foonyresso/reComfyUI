"""Starts ComfyUI again in the same place with the same arguments. It works while the process still answers at all: a
generation that hangs, or ComfyUI's own server that is stuck. A process that is frozen whole cannot restart itself."""
import os
import subprocess
import sys


def restart():
    arguments = [sys.executable, *sys.orig_argv[1:]]
    if sys.platform == "win32":  # execv does not quote there, and a folder may have spaces in its name
        arguments = [subprocess.list2cmdline([argument]) for argument in arguments]
    print("[reComfyUI] The friend restarts ComfyUI", flush=True)
    os.execv(sys.executable, arguments)
