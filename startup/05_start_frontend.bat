@echo off
rem ============================================================================
rem 05_start_frontend.bat - Start React/Vite Frontend without duplicates
rem ============================================================================

if not defined PROJECT_ROOT call "%~dp0config.bat"

powershell -NoProfile -ExecutionPolicy Bypass -Command "$c = Get-NetTCPConnection -LocalPort %FRONTEND_PORT% -State Listen -ErrorAction SilentlyContinue; if ($c) { exit 0 } else { exit 1 }" >nul 2>&1
if not errorlevel 1 (
  echo [%DATE% %TIME%] [SKIP] Frontend already listening on port %FRONTEND_PORT%. >> "%STARTUP_LOG%"
  exit /b 0
)

echo [%DATE% %TIME%] [STEP 5] Starting Frontend (Vite) on port %FRONTEND_PORT%... >> "%STARTUP_LOG%"

powershell -NoProfile -ExecutionPolicy Bypass -Command "$cmd = 'cd /d \"%PROJECT_ROOT%\" && node node_modules/vite/bin/vite.js --host localhost --port %FRONTEND_PORT% > \"%FRONTEND_LOG%\" 2>&1'; Start-Process -FilePath 'cmd.exe' -ArgumentList '/c', $cmd -WorkingDirectory '%PROJECT_ROOT%' -WindowStyle Hidden"
if errorlevel 1 (
  echo [ERROR] Failed to spawn Frontend process.
  echo [%DATE% %TIME%] [ERROR] Failed to spawn Frontend process. >> "%STARTUP_LOG%"
  exit /b 1
)

exit /b 0
