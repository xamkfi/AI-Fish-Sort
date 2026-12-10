@echo off
setlocal
if not defined FISH_SSH_HOST set "FISH_SSH_HOST=aifishsort@20.50.255.164"
if not defined FISH_SSH_KEY set "FISH_SSH_KEY=%USERPROFILE%\.ssh\ZK-VM-LINUX-AIFISHSORT1D_key.pem"
echo Paivitetaan Linux-palvelin GitHubin main-haarasta...
ssh -o IdentitiesOnly=yes -o StrictHostKeyChecking=yes -i "%FISH_SSH_KEY%" %FISH_SSH_HOST% "cd /home/aifishsort/AI-Fish-Sort && bash deploy.sh"
set "RESULT=%ERRORLEVEL%"
if not "%RESULT%"=="0" echo Paivitys epaonnistui. Tarkista ylla oleva ilmoitus.
if "%RESULT%"=="0" echo Valmis: https://aifishsort.westeurope.cloudapp.azure.com
if /i not "%~1"=="--no-pause" pause
exit /b %RESULT%
