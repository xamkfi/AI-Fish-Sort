@echo off
setlocal EnableExtensions
cd /d "%~dp0.." || exit /b 1
if not "%LOCAL_SCRIPT%"=="kickstart.sh" if not "%LOCAL_SCRIPT%"=="rebuild.sh" exit /b 2
rem Use Git Bash, not the Windows WSL launcher named bash.exe.
set "GIT_BASH="
for %%G in (git.exe) do if exist "%%~dp$PATH:G..\bin\bash.exe" set "GIT_BASH=%%~dp$PATH:G..\bin\bash.exe"
if not defined GIT_BASH if exist "%ProgramFiles%\Git\bin\bash.exe" set "GIT_BASH=%ProgramFiles%\Git\bin\bash.exe"
if not defined GIT_BASH if exist "%LocalAppData%\Programs\Git\bin\bash.exe" set "GIT_BASH=%LocalAppData%\Programs\Git\bin\bash.exe"
if not defined GIT_BASH (
    echo Asenna Git for Windows ja Docker Desktop ennen kaynnistysta. >&2
    exit /b 1
)
"%GIT_BASH%" "./%LOCAL_SCRIPT%" %*
exit /b %errorlevel%
