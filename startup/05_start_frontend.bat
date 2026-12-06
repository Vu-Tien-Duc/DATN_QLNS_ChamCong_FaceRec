@echo off
rem ============================================================================
rem 05_start_frontend.bat - Start React/Vite Frontend and track owned PID
rem ============================================================================

if not defined PROJECT_ROOT call "%~dp0config.bat"

powershell -NoProfile -ExecutionPolicy Bypass -Command "$c = Get-NetTCPConnection -LocalPort %FRONTEND_PORT% -State Listen -ErrorAction SilentlyContinue; if ($c) { exit 0 } else { exit 1 }" >nul 2>&1
if not errorlevel 1 (
  echo [%DATE% %TIME%] [SKIP] Frontend already listening on port %FRONTEND_PORT%. >> "%STARTUP_LOG%"
  exit /b 0
)

for /f "usebackq delims=" %%P in (`powershell -NoProfile -ExecutionPolicy Bypass -Command "$cmd = 'cd /d \"%PROJECT_ROOT%\" && node node_modules/vite/bin/vite.js --host localhost --port %FRONTEND_PORT% > \"%FRONTEND_LOG%\" 2>&1'; $p = Start-Process -FilePath 'cmd.exe' -ArgumentList '/c', $cmd -WorkingDirectory '%PROJECT_ROOT%' -WindowStyle Hidden -PassThru; Write-Output $p.Id"`) do set "SPAWNED_PID=%%P"
if not defined SPAWNED_PID (
  echo [ERROR] Failed to spawn Frontend process.
  echo [%DATE% %TIME%] [ERROR] Failed to spawn Frontend process. >> "%STARTUP_LOG%"
  exit /b 1
)

node "%~dp0lib\processLifecycle.js" --register frontend "%SPAWNED_PID%" "%FRONTEND_PORT%"
exit /b 0
