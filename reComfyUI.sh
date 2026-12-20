#!/bin/sh
# Opens reComfyUI in its own window, using the Python that ComfyUI already has.
cd "$(dirname "$0")" || exit 1
for python in ../../venv/bin/python ../../.venv/bin/python; do
  [ -x "$python" ] && exec "$python" desktop/launch.py "$@"
done
exec python3 desktop/launch.py "$@"
