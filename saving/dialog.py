"""The system's own "choose a folder" and "save as" windows. Run as a separate program, so ComfyUI never waits inside
a window toolkit. Prints the chosen path as JSON ("" when cancelled).

    python dialog.py folder|file <start folder> <title> [<file name>]
"""
import json
import os
import sys
import tkinter
from tkinter import filedialog


def main(mode, start, title, name=""):
    if sys.platform == "win32":
        import ctypes
        try:
            ctypes.windll.shcore.SetProcessDpiAwareness(1)  # otherwise the window is blurred on a scaled screen
        except (AttributeError, OSError):
            pass
    root = tkinter.Tk()
    root.withdraw()
    root.attributes("-topmost", True)  # above the browser that asked for it
    root.update()
    options = {"parent": root, "initialdir": start, "title": title}
    if mode == "folder":
        path = filedialog.askdirectory(**options)
    else:
        extension = os.path.splitext(name)[1]
        path = filedialog.asksaveasfilename(initialfile=name, defaultextension=extension,
                                            filetypes=[(extension[1:].upper(), "*" + extension)], **options)
    root.destroy()
    print(json.dumps(path or ""))


if __name__ == "__main__":
    main(*sys.argv[1:])
