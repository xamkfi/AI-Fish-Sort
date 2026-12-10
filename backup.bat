@echo off
setlocal
powershell.exe -NoProfile -File "%~dp0ops\download-backup.ps1"
set "RESULT=%ERRORLEVEL%"
if /i not "%~1"=="--no-pause" pause
exit /b %RESULT%
