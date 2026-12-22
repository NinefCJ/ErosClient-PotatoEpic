@echo off
rem Legacy entry now delegates to the unified one-key pipeline at repo root:
rem build -> pack -> smoke -> verify -> doctor
call "%~dp0..\build-all.bat" %*
exit /b %ERRORLEVEL%
