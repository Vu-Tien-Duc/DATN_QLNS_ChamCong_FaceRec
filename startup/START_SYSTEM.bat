@echo off
rem ============================================================================
rem START_SYSTEM.bat - Smart Startup Orchestrator (Single Entry Point)
rem ============================================================================

chcp 65001 >nul 2>&1
title University HR Attendance System - Smart Startup
call "%~dp0config.bat"

set "NO_PAUSE=0"
if /i "%~1"=="--no-pause" set "NO_PAUSE=1"

if not exist "%LOG_DIR%" mkdir "%LOG_DIR%" >nul 2>&1
for /f "usebackq delims=" %%T in (`powershell -NoProfile -ExecutionPolicy Bypass -Command "[DateTimeOffset]::Now.ToUnixTimeSeconds()"`) do set "START_EPOCH=%%T"

echo ============================================================================ > "%STARTUP_LOG%"
echo [%DATE% %TIME%] Smart Startup Session Started >> "%STARTUP_LOG%"
echo ============================================================================ >> "%STARTUP_LOG%"

cls
echo ========================================
echo        UNIVERSITY HR ATTENDANCE SYSTEM
echo ========================================
echo.

rem [1/6] Checking Environment
call "%~dp001_check_environment.bat"
if errorlevel 1 (
  echo [1/6] Checking Environment       [FAIL]
  goto :startup_failed
)
echo [1/6] Checking Environment       [PASS]

rem [2/6] Checking Database
call "%~dp002_start_database.bat"
if errorlevel 1 (
  echo [2/6] Checking Database          [FAIL]
  goto :startup_failed
)
echo [2/6] Checking Database          [PASS]

rem [3/6] Starting Backend
call "%~dp003_start_backend.bat"
if errorlevel 1 (
  echo [3/6] Starting Backend           [FAIL]
  goto :startup_failed
)
echo [3/6] Starting Backend           [PASS]

rem [4/6] Starting AI Service (parallel, non-blocking for core HR features)
call "%~dp004_start_ai_service.bat"
set "AI_STEP_CODE=%ERRORLEVEL%"
if "%AI_STEP_CODE%"=="0" (
  echo [4/6] Starting AI Service        [PASS]
) else (
  echo [4/6] Starting AI Service        [SKIP]
)

rem [5/6] Starting Frontend
call "%~dp005_start_frontend.bat"
if errorlevel 1 (
  echo [5/6] Starting Frontend          [FAIL]
  goto :startup_failed
)
echo [5/6] Starting Frontend          [PASS]

rem [6/6] Checking System Readiness
call "%~dp006_wait_services.bat"
if errorlevel 1 (
  echo [6/6] Checking System Readiness  [FAIL]
  goto :startup_failed
)
echo [6/6] Checking System Readiness  [PASS]

for /f "usebackq delims=" %%T in (`powershell -NoProfile -ExecutionPolicy Bypass -Command "[DateTimeOffset]::Now.ToUnixTimeSeconds()"`) do set "END_EPOCH=%%T"
set /a ELAPSED_SEC=END_EPOCH - START_EPOCH

echo [%DATE% %TIME%] SYSTEM READY in %ELAPSED_SEC% seconds >> "%STARTUP_LOG%"

echo.
echo ========================================
echo SYSTEM READY
echo Startup Time: %ELAPSED_SEC% seconds
echo Frontend: %FRONTEND_URL%
echo Backend:  %BACKEND_URL%
if defined AI_READY_STATE (
  echo AI Face:  http://127.0.0.1:%AI_PORT% ^(%AI_READY_STATE%^)
)
echo.
echo Opening browser...
echo ========================================

call "%~dp007_open_browser.bat"
if errorlevel 1 (
  echo [WARN] Browser auto-open failed. Please open %FRONTEND_URL% manually.
)

if "%NO_PAUSE%"=="0" (
  echo.
  echo Press any key to close this status window ^(services continue running in background^)...
  pause >nul
)
exit /b 0

:startup_failed
for /f "usebackq delims=" %%T in (`powershell -NoProfile -ExecutionPolicy Bypass -Command "[DateTimeOffset]::Now.ToUnixTimeSeconds()"`) do set "END_EPOCH=%%T"
set /a ELAPSED_SEC=END_EPOCH - START_EPOCH
echo [%DATE% %TIME%] STARTUP FAILED after %ELAPSED_SEC% seconds >> "%STARTUP_LOG%"
echo.
echo ========================================
echo STARTUP FAILED ^(after %ELAPSED_SEC% seconds^)
echo [INFO] Check startup\logs\startup.log for details.
echo [INFO] Website will not be opened.
echo ========================================
if "%NO_PAUSE%"=="0" (
  echo.
  echo Press any key to exit...
  pause >nul
)
exit /b 1
