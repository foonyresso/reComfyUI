"""Packs the friend's program: Electron for Windows, guest/client and the connection (address, key, certificate).
The friend unpacks it and starts reComfy.exe; nothing is installed. The archive opens this computer's port, so it is made
on demand, handed to the page and deleted here."""
import json
import os
import tempfile
import zipfile

from ..desktop import launch
from . import certificate, config

HERE = os.path.dirname(os.path.abspath(__file__))
CLIENT = os.path.join(HERE, "client")
ROOT = os.path.dirname(HERE)
SHARED = {  # what the friend's program takes from the window and the page
    "icon.png": os.path.join(ROOT, "desktop", "app", "icon.png"),
    "mark.svg": os.path.join(ROOT, "web", "img", "mark.svg"),
    "splash.css": os.path.join(ROOT, "web", "css", "splash.css"),
}
FOLDER = "reComfy"


def inside(folder):
    for parent, _, names in os.walk(folder):
        for name in names:
            path = os.path.join(parent, name)
            yield path, os.path.relpath(path, folder).replace(os.sep, "/")


def add_client(archive, root):
    saved = config.read()
    with open(certificate.ensure()[0], encoding="ascii") as f:
        connection = {"address": saved["address"], "key": saved["key"], "certificate": f.read()}
    for path, name in inside(CLIENT):
        archive.write(path, f"{root}/{name}")
    for name, path in SHARED.items():
        archive.write(path, f"{root}/{name}")
    archive.writestr(f"{root}/connection.json", json.dumps(connection))


def make():
    """Returns the path of the archive. The first time Electron for Windows may have to be downloaded."""
    config.write()
    try:
        program = launch.install("win32-x64")
    except SystemExit as error:  # launch.py is also a program and ends that way
        raise RuntimeError(error)
    handle, path = tempfile.mkstemp(suffix=".zip")
    os.close(handle)
    try:
        with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED, compresslevel=4) as archive:
            for file, name in inside(os.path.dirname(program)):
                if name != "resources/default_app.asar":
                    archive.write(file, f"{FOLDER}/{'reComfy.exe' if name == 'electron.exe' else name}")
            add_client(archive, f"{FOLDER}/resources/app")
    except BaseException:
        os.remove(path)
        raise
    return path
