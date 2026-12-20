@echo off
rem Opens reComfyUI in its own window, using the Python that ComfyUI already has.
setlocal
cd /d "%~dp0"
for %%P in ("..\..\venv\Scripts\python.exe" "..\..\.venv\Scripts\python.exe" "..\..\..\python_embeded\python.exe") do (
  if exist %%P (
    %%P desktop\launch.py %* || pause
    exit /b
  )
)
python desktop\launch.py %* || pause
