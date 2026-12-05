@echo off
rem ============================================================================
rem config.bat - Central configuration for Smart Startup (no secrets stored)
rem ============================================================================

for %%I in ("%~dp0..") do set "PROJECT_ROOT=%%~fI"
set "STARTUP_DIR=%~dp0"
set "LOG_DIR=%PROJECT_ROOT%\startup\logs"
set "STARTUP_LOG=%LOG_DIR%\startup.log"
set "BACKEND_LOG=%LOG_DIR%\backend.log"
set "FRONTEND_LOG=%LOG_DIR%\frontend.log"
set "AI_LOG=%LOG_DIR%\ai_service.log"

set "BACKEND_PORT=5000"
set "FRONTEND_PORT=5173"
set "AI_PORT=8001"
set "DB_HOST=localhost"
set "DB_PORT=1433"
set "DB_INSTANCE="
set "DB_NAME=DATN_QLNS_ChamCong_FaceRec"
set "MINIO_ENDPOINT=localhost"
set "MINIO_PORT=9002"
set "MINIO_USE_SSL=false"

if exist "%PROJECT_ROOT%\.env" (
  for /f "usebackq tokens=1,* delims==" %%A in ("%PROJECT_ROOT%\.env") do (
    if /i "%%A"=="PORT" if not "%%B"=="" set "BACKEND_PORT=%%B"
    if /i "%%A"=="DB_HOST" if not "%%B"=="" set "DB_HOST=%%B"
    if /i "%%A"=="DB_PORT" if not "%%B"=="" set "DB_PORT=%%B"
    if /i "%%A"=="DB_INSTANCE" if not "%%B"=="" set "DB_INSTANCE=%%B"
    if /i "%%A"=="DB_NAME" if not "%%B"=="" set "DB_NAME=%%B"
    if /i "%%A"=="MINIO_ENDPOINT" if not "%%B"=="" set "MINIO_ENDPOINT=%%B"
    if /i "%%A"=="MINIO_PORT" if not "%%B"=="" set "MINIO_PORT=%%B"
    if /i "%%A"=="MINIO_USE_SSL" if not "%%B"=="" set "MINIO_USE_SSL=%%B"
  )
)

set "BACKEND_URL=http://127.0.0.1:%BACKEND_PORT%"
set "BACKEND_HEALTH_URL=http://127.0.0.1:%BACKEND_PORT%/api/health"
set "BACKEND_DATA_PROBE_URL=http://127.0.0.1:%BACKEND_PORT%/api/cong-khai/giang-vien/thong-ke"
set "FRONTEND_URL=http://localhost:%FRONTEND_PORT%"
set "AI_HEALTH_URL=http://127.0.0.1:%AI_PORT%/health"
set "MINIO_SCHEME=http"
if /i "%MINIO_USE_SSL%"=="true" set "MINIO_SCHEME=https"
set "MINIO_HEALTH_URL=%MINIO_SCHEME%://%MINIO_ENDPOINT%:%MINIO_PORT%/minio/health/live"

set "WAIT_TIMEOUT_SEC=45"
set "POLL_INTERVAL_SEC=1"

set "PYTHON_EXE="
if exist "%PROJECT_ROOT%\.venv\Scripts\python.exe" (
  set "PYTHON_EXE=%PROJECT_ROOT%\.venv\Scripts\python.exe"
) else (
  where python >nul 2>&1
  if not errorlevel 1 set "PYTHON_EXE=python"
)

if not exist "%LOG_DIR%" mkdir "%LOG_DIR%" >nul 2>&1
