@echo off
setlocal
cd /d "%~dp0.." || exit /b 1
if exist ".deploy\current-version" exit /b 2
if /i "%NODE_ENV%"=="production" exit /b 2

color 0A
echo ===================================================
echo TUHOTAAN JA RAKENNETAAN TIETOKANTA UUDELLEEN...
echo ===================================================
echo.

call npm run db:reset
if %ERRORLEVEL% NEQ 0 (
    color 0C
    echo.
    echo ===================================================
    echo VIRHE: Tietokannan nollaus epäonnistui.
    echo ===================================================
    pause
    exit /b 1
)

echo.
echo ===================================================
echo VALMIS! Tietokanta on nollattu onnistuneesti!
echo ===================================================
pause
