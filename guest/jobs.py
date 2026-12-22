"""What belongs to the friend: the jobs that came through the door and the pictures they made. Everything else in ComfyUI
(the user's queue, history and pictures) is invisible to the friend."""
from collections import OrderedDict

REMEMBERED = 5000
MOST_WAITING = 100
# The messages the page listens to. The rest (other extensions, logs) is not for the friend.
MESSAGES = {"execution_start", "executing", "progress", "execution_success", "execution_error", "execution_interrupted"}
ENDS = {"execution_success", "execution_error", "execution_interrupted"}
OUR_MESSAGES = {"recomfy.adetailer"}  # without a job id


class Belongings:
    def __init__(self):
        self.jobs = OrderedDict()      # id: whether the picture is to be saved
        self.pictures = OrderedDict()  # (subfolder, filename) in ComfyUI's temporary folder

    def add_job(self, id, keep):
        self.jobs[id] = keep
        while len(self.jobs) > REMEMBERED:
            self.jobs.popitem(last=False)

    def add_picture(self, subfolder, filename):
        self.pictures[(subfolder, filename)] = True
        while len(self.pictures) > REMEMBERED:
            self.pictures.popitem(last=False)

    def queue(self, found):
        """The queue as the page reads it, with only the friend's jobs."""
        return {part: [[item[0], item[1]] for item in found[part] if item[1] in self.jobs]
                for part in ("queue_running", "queue_pending")}

    def history(self, id, entry):
        """The end of a job as the page reads it: the pictures, and the times or the error without paths of this computer."""
        outputs = {}
        for node, output in entry.get("outputs", {}).items():
            images = [{key: image[key] for key in ("filename", "subfolder", "type", "kind") if key in image}
                      for image in output.get("images", []) if image.get("type") == "temp"]
            for image in images:
                self.add_picture(image["subfolder"], image["filename"])
            outputs[node] = {"images": images}
        messages = [[name, {key: data[key] for key in ("prompt_id", "timestamp", "exception_message") if key in data}]
                    for name, data in entry.get("status", {}).get("messages", [])]
        return {"outputs": outputs, "status": {"messages": messages}, "recomfy_keep": self.jobs[id]}


class Hearing:
    """Decides which websocket messages of ComfyUI go to the friend. A job without a client is announced to everybody,
    so previews pass only while a job of the friend is running."""
    def __init__(self, belongings):
        self.belongings = belongings
        self.ours = False

    def text(self, message):
        kind, data = message.get("type"), message.get("data") or {}
        if kind in OUR_MESSAGES:
            return message if self.ours else None
        id = data.get("prompt_id")
        if kind not in MESSAGES or not id:
            return None
        if id not in self.belongings.jobs:
            self.ours = False
            return None
        self.ours = kind not in ENDS
        return {"type": kind, "data": {key: data[key] for key in ("prompt_id", "node", "value", "max") if key in data}}

    def binary(self, data):
        return self.ours and data[:4] == b"\0\0\0\1"  # a preview picture
