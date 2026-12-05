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

rem [1/3] Checking Environment
call "%~dp001_check_environment.bat"
if errorlevel 1 (
  echo [1/3] Checking Environment       [FAIL]
  goto :startup_failed
)
echo [1/3] Checking Environment       [PASS]

rem [2/3] Starting MinIO
call "%~dp002_start_minio.bat"
if errorlevel 1 (
  echo [2/3] Starting MinIO             [FAIL]
  goto :startup_failed
)
echo [2/3] Starting MinIO             [PASS]

rem [3/3] Checking Database
call "%~dp002_start_database.bat"
if errorlevel 1 (
  echo [3/3] Checking Database          [FAIL]
  goto :startup_failed
)
echo [3/3] Checking Database          [PASS]

echo.
echo ========================================
echo Starting managed services in this window.
echo Press Ctrl+C to stop the services and MinIO.
echo Frontend: %FRONTEND_URL%
echo Backend:  %BACKEND_URL%
echo MinIO:    %MINIO_ENDPOINT%:%MINIO_PORT%
echo ========================================

pushd "%PROJECT_ROOT%"
if /i "%MINIO_ENDPOINT%"=="localhost" goto :run_with_local_minio
if "%MINIO_ENDPOINT%"=="127.0.0.1" goto :run_with_local_minio
if "%MINIO_ENDPOINT%"=="::1" goto :run_with_local_minio

echo [%DATE% %TIME%] Running npm run dev with external MinIO. >> "%STARTUP_LOG%"
call npm run dev:managed
set "DEV_EXIT=%ERRORLEVEL%"
goto :services_stopped

:run_with_local_minio
echo [%DATE% %TIME%] Running npm run dev:managed with MinIO lifecycle managed by startup. >> "%STARTUP_LOG%"
call npm run dev:managed
set "DEV_EXIT=%ERRORLEVEL%"
if "%MINIO_STARTED_HERE%"=="1" (
  docker compose -f docker-compose.minio.yml stop minio
  if errorlevel 1 (
    echo [WARN] Could not stop MinIO cleanly. Check Docker Desktop.
    echo [%DATE% %TIME%] [WARN] MinIO stop failed after development services exited. >> "%STARTUP_LOG%"
  )
)

:services_stopped
popd
if "%DEV_EXIT%"=="0" (
  echo.
  echo Services stopped.
  echo [%DATE% %TIME%] Managed services stopped. >> "%STARTUP_LOG%"
) else (
  echo.
  echo Services exited with code %DEV_EXIT%.
  echo [%DATE% %TIME%] Managed services exited with code %DEV_EXIT%. >> "%STARTUP_LOG%"
)
if "%NO_PAUSE%"=="0" (
  echo Press any key to close this window...
  pause >nul
)
exit /b %DEV_EXIT%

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
if "%MINIO_STARTED_HERE%"=="1" if /i "%MINIO_ENDPOINT%"=="localhost" docker compose -f "%PROJECT_ROOT%\docker-compose.minio.yml" stop minio >nul 2>&1
if "%MINIO_STARTED_HERE%"=="1" if "%MINIO_ENDPOINT%"=="127.0.0.1" docker compose -f "%PROJECT_ROOT%\docker-compose.minio.yml" stop minio >nul 2>&1
if "%MINIO_STARTED_HERE%"=="1" if "%MINIO_ENDPOINT%"=="::1" docker compose -f "%PROJECT_ROOT%\docker-compose.minio.yml" stop minio >nul 2>&1
if "%NO_PAUSE%"=="0" (
  echo.
  echo Press any key to exit...
  pause >nul
)
exit /b 1
