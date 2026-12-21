@echo off
setlocal
cd /d "%~dp0"
set "MVN="
for /f "delims=" %%F in ('where mvn.cmd 2^>nul') do if not defined MVN set "MVN=%%F"
if not defined MVN for /d %%D in ("%ProgramFiles%\JetBrains\IntelliJ IDEA*") do if exist "%%~fD\plugins\maven\lib\maven3\bin\mvn.cmd" set "MVN=%%~fD\plugins\maven\lib\maven3\bin\mvn.cmd"
if not defined MVN (
  echo Maven 3.9 or IntelliJ IDEA with bundled Maven is required to build from source.
  exit /b 1
)
call "%MVN%" -B -ntp package %*
exit /b %errorlevel%
