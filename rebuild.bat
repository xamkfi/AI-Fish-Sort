@echo off
setlocal
set "LOCAL_SCRIPT=rebuild.sh"
call "%~dp0ops\local.bat" %*
exit /b %errorlevel%
