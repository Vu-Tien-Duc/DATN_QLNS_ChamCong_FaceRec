@echo off
rem ============================================================================
rem 04_start_ai_service.bat - Start FastAPI Face AI Service and track owned PID
rem ============================================================================

if not defined PROJECT_ROOT call "%~dp0config.bat"

if not defined PYTHON_EXE (
  echo [%DATE% %TIME%] [SKIP] Python not configured; skipping AI Service. >> "%STARTUP_LOG%"
  exit /b 2
)

if not exist "%PROJECT_ROOT%\face-service\app.py" (
  echo [%DATE% %TIME%] [SKIP] face-service/app.py not found; skipping AI Service. >> "%STARTUP_LOG%"
  exit /b 2
)

powershell -NoProfile -ExecutionPolicy Bypass -Command "$c = Get-NetTCPConnection -LocalPort %AI_PORT% -State Listen -ErrorAction SilentlyContinue; if ($c) { exit 0 } else { exit 1 }" >nul 2>&1
if not errorlevel 1 (
  echo [%DATE% %TIME%] [SKIP] AI Service already listening on port %AI_PORT%. >> "%STARTUP_LOG%"
  exit /b 0
)

"%PYTHON_EXE%" -c "import fastapi, uvicorn" >nul 2>&1
if errorlevel 1 (
  echo [%DATE% %TIME%] [WARN] AI dependencies unavailable; skipping AI Service. >> "%STARTUP_LOG%"
  exit /b 2
)

for /f "usebackq delims=" %%P in (`powershell -NoProfile -ExecutionPolicy Bypass -Command "$cmd = 'cd /d \"%PROJECT_ROOT%\" && set PYTHONIOENCODING=utf-8&& set PYTHONUNBUFFERED=1&& set NO_ALBUMENTATIONS_UPDATE=1&& \"%PYTHON_EXE%\" -m uvicorn app:app --app-dir face-service --host 127.0.0.1 --port %AI_PORT% --log-level warning > \"%AI_LOG%\" 2>&1'; $p = Start-Process -FilePath 'cmd.exe' -ArgumentList '/c', $cmd -WorkingDirectory '%PROJECT_ROOT%' -WindowStyle Hidden -PassThru; Write-Output $p.Id"`) do set "SPAWNED_PID=%%P"
if not defined SPAWNED_PID (
  echo [%DATE% %TIME%] [WARN] Failed to spawn AI Service process. >> "%STARTUP_LOG%"
  exit /b 2
)

node "%~dp0lib\processLifecycle.js" --register ai_service "%SPAWNED_PID%" "%AI_PORT%"
exit /b 0
