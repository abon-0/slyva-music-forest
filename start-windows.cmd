@echo off
setlocal
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js was not found.
  pause
  exit /b 1
)
node "%~dp0serve.cjs" --open
if errorlevel 1 pause
