@echo off
setlocal
set "LOCAL_SCRIPT=kickstart.sh"
call "%~dp0ops\local.bat" %*
exit /b %errorlevel%
