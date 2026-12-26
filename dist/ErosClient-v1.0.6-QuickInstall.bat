@echo off
chcp 65001 >nul
set "EROS_SCRIPT_DIR=%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0ErosClient-v1.0.6-Installer.ps1" %*
set "EROS_RC=%ERRORLEVEL%"
if "%EROSCLIENT_INSTALLER_NONINTERACTIVE%"=="1" exit /b %EROS_RC%
pause
exit /b %EROS_RC%
