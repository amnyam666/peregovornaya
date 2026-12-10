@echo off
cd /d "%~dp0"

set PY=
where py >nul 2>nul && set PY=py -3
if not defined PY (
  where python >nul 2>nul && set PY=python
)
if not defined PY (
  if exist "%LOCALAPPDATA%\Python\pythoncore-3.14-64\python.exe" set PY="%LOCALAPPDATA%\Python\pythoncore-3.14-64\python.exe"
)
if not defined PY (
  echo Python 3.12 or newer is required.
  pause
  exit /b 1
)

cd backend
%PY% -m uvicorn app.main:app --host 127.0.0.1 --port 8000
if errorlevel 1 pause
