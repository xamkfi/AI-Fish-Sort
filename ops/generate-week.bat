@echo off
setlocal
cd /d "%~dp0.." || exit /b 1

if /i "%~1"=="--help" (
    echo Run ops\generate-week.bat to replace its previous demo observations with 45,000 new observations for the last 63 days including today.
    exit /b 0
)
if not "%~1"=="" (
    echo Unexpected arguments. See ops\generate-week.bat --help. >&2
    exit /b 2
)
if exist ".deploy\current-version" (
    echo generate-week.bat requires a development checkout. >&2
    exit /b 2
)
if not exist ".env" (
    echo Missing local .env. See .env.example. >&2
    exit /b 1
)

set "NODE_ENV=development"
node bin\generate-demo-week.js
exit /b %errorlevel%
