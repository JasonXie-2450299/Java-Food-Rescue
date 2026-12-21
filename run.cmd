@echo off
setlocal
cd /d "%~dp0"
where java >nul 2>&1
if errorlevel 1 (
  echo Install Java 17 or later first.
  pause
  exit /b 1
)
if exist foodrescue.jar goto launch
if exist target\foodrescue.jar goto launch
call build.cmd
if errorlevel 1 (
  pause
  exit /b 1
)
:launch
if not defined PORT set PORT=8080
echo Open http://127.0.0.1:%PORT%/ after the server starts. Press Ctrl+C to stop.
if exist foodrescue.jar (
  java -jar foodrescue.jar
) else (
  java -jar target\foodrescue.jar
)
if errorlevel 1 pause
