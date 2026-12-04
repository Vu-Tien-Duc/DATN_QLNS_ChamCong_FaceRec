@echo off
rem ============================================================================
rem 03_start_backend.bat - Start Node.js Express Backend without duplicates
rem ============================================================================

if not defined PROJECT_ROOT call "%~dp0config.bat"

powershell -NoProfile -ExecutionPolicy Bypass -Command "$c = Get-NetTCPConnection -LocalPort %BACKEND_PORT% -State Listen -ErrorAction SilentlyContinue; if ($c) { exit 0 } else { exit 1 }" >nul 2>&1
if not errorlevel 1 (
  echo [%DATE% %TIME%] [SKIP] Backend already listening on port %BACKEND_PORT%. >> "%STARTUP_LOG%"
  exit /b 0
)

echo [%DATE% %TIME%] [STEP 3] Starting Backend on port %BACKEND_PORT%... >> "%STARTUP_LOG%"

powershell -NoProfile -ExecutionPolicy Bypass -Command "$cmd = 'cd /d \"%PROJECT_ROOT%\" && node server/server.js > \"%BACKEND_LOG%\" 2>&1'; Start-Process -FilePath 'cmd.exe' -ArgumentList '/c', $cmd -WorkingDirectory '%PROJECT_ROOT%' -WindowStyle Hidden"
if errorlevel 1 (
  echo [ERROR] Failed to spawn Backend process.
  echo [%DATE% %TIME%] [ERROR] Failed to spawn Backend process. >> "%STARTUP_LOG%"
  exit /b 1
)

exit /b 0
