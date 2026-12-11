@echo off
rem ErosClient unified build - one click: build -> verify -> smoke
cd /d "%~dp0.."
echo [1/3] build v1.9.28 ...
node unified-tools/build-unified.js
if errorlevel 1 goto :err
echo [2/3] verify ...
node unified-tools/verify-unified.js
if errorlevel 1 goto :err
echo [3/3] smoke ...
node unified-tools/smoke-unified.js
if errorlevel 1 goto :err
echo.
echo ALL GREEN - output in erosclient-1.9.28\
pause
exit /b 0
:err
echo.
echo FAILED - see log above
pause
exit /b 1
