@echo off
rem ============================================================================
rem 07_open_browser.bat - Open browser only when Frontend & Backend are ready
rem ============================================================================

if not defined PROJECT_ROOT call "%~dp0config.bat"

rem Final guard: refuse to open if Backend or Frontend is not responding
powershell -NoProfile -ExecutionPolicy Bypass -Command "try { $b = Invoke-WebRequest -Uri '%BACKEND_HEALTH_URL%' -UseBasicParsing -TimeoutSec 3; $f = Invoke-WebRequest -Uri '%FRONTEND_URL%' -UseBasicParsing -TimeoutSec 3; if ($b.StatusCode -eq 200 -and $f.StatusCode -eq 200) { exit 0 } else { exit 1 } } catch { exit 1 }" >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Services are not ready. Website will not be opened.
  echo [%DATE% %TIME%] [ERROR] Refused to open browser; services not ready. >> "%STARTUP_LOG%"
  exit /b 1
)

rem Avoid duplicate tabs if an existing browser window already has the app open
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$sig = '[DllImport(\"user32.dll\")] public static extern bool SetForegroundWindow(IntPtr hWnd); [DllImport(\"user32.dll\")] public static extern bool ShowWindowAsync(IntPtr hWnd, int nCmdShow);'; " ^
  "$w32 = Add-Type -MemberDefinition $sig -Name Win32Focus -Namespace StartupUtil -PassThru; " ^
  "$procs = Get-Process msedge, chrome, firefox, brave -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 -and $_.MainWindowTitle -match '5173|Nhan su|Diem danh|Cham cong|Dang nhap|Giang vien' }; " ^
  "if ($procs) { $h = ($procs | Select-Object -First 1).MainWindowHandle; $w32::ShowWindowAsync($h, 9) | Out-Null; $w32::SetForegroundWindow($h) | Out-Null; exit 0 } else { exit 1 }" >nul 2>&1

if not errorlevel 1 (
  echo [%DATE% %TIME%] [INFO] Existing application browser window focused; skipped duplicate tab. >> "%STARTUP_LOG%"
  exit /b 0
)

start "" "%FRONTEND_URL%"
echo [%DATE% %TIME%] [PASS] Opened browser at %FRONTEND_URL% >> "%STARTUP_LOG%"
exit /b 0
