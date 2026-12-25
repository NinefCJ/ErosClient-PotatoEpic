@echo off
setlocal
cd /d "%~dp0"

echo ============================================================
echo   ErosClient - One-Key Build + Verify
echo   Pipeline: build -^> pack -^> smoke -^> verify -^> dist -^> doctor
echo ============================================================

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js not found in PATH. Install Node.js first.
  pause
  exit /b 1
)
node --version

echo.
echo [onekey] starting pipeline...
node unified-tools\build.js all %*
set RC=%ERRORLEVEL%

echo.
echo ============================================================
if "%RC%"=="0" (
  echo   RESULT: OK - all stages passed
) else (
  echo   RESULT: FAILED - see log above ^(exit %RC%^)
)
echo ============================================================
pause
endlocal & exit /b %RC%
