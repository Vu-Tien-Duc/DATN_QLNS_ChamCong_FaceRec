@echo off
rem ============================================================================
rem 01_check_environment.bat - Validate runtimes, folders, .env, and ports
rem ============================================================================

if not defined PROJECT_ROOT call "%~dp0config.bat"

set "ENV_ERROR=0"
set "AI_AVAILABLE=0"
set "BACKEND_RUNNING=0"
set "FRONTEND_RUNNING=0"
set "AI_RUNNING=0"

echo [%DATE% %TIME%] [STEP 1] Checking environment... >> "%STARTUP_LOG%"

where node >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Node.js is not installed or not in PATH.
  echo [%DATE% %TIME%] [ERROR] Node.js not found. >> "%STARTUP_LOG%"
  exit /b 1
)
for /f "delims=" %%V in ('node -v 2^>nul') do set "NODE_VER=%%V"

where npm >nul 2>&1
if errorlevel 1 (
  echo [ERROR] npm is not installed or not in PATH.
  echo [%DATE% %TIME%] [ERROR] npm not found. >> "%STARTUP_LOG%"
  exit /b 1
)

if not exist "%PROJECT_ROOT%\server\server.js" (
  echo [ERROR] Missing Backend entry file: server\server.js
  echo [%DATE% %TIME%] [ERROR] Missing server\server.js >> "%STARTUP_LOG%"
  exit /b 1
)

if not exist "%PROJECT_ROOT%\src" (
  echo [ERROR] Missing Frontend directory: src
  echo [%DATE% %TIME%] [ERROR] Missing src directory >> "%STARTUP_LOG%"
  exit /b 1
)

if not exist "%PROJECT_ROOT%\node_modules\vite\bin\vite.js" (
  echo [ERROR] Missing node_modules/vite. Run npm install first.
  echo [%DATE% %TIME%] [ERROR] Missing node_modules/vite >> "%STARTUP_LOG%"
  exit /b 1
)

if not exist "%PROJECT_ROOT%\.env" (
  echo [ERROR] Missing .env configuration file at project root.
  echo [%DATE% %TIME%] [ERROR] Missing .env file >> "%STARTUP_LOG%"
  exit /b 1
)

if defined PYTHON_EXE (
  if exist "%PROJECT_ROOT%\face-service\app.py" (
    "%PYTHON_EXE%" -c "import fastapi, uvicorn" >nul 2>&1
    if not errorlevel 1 (
      set "AI_AVAILABLE=1"
    ) else (
      echo [ERROR] Face Service dependencies are missing. Install face-service\requirements.txt first.
      echo [%DATE% %TIME%] [ERROR] Python found but fastapi/uvicorn unavailable. >> "%STARTUP_LOG%"
      set "ENV_ERROR=1"
    )
  ) else (
    echo [ERROR] Missing Face Service entry file: face-service\app.py
    echo [%DATE% %TIME%] [ERROR] Missing face-service\app.py >> "%STARTUP_LOG%"
    set "ENV_ERROR=1"
  )
) else (
  echo [ERROR] Python runtime not found. Install Python and face-service dependencies first.
  echo [%DATE% %TIME%] [ERROR] Python runtime not found. >> "%STARTUP_LOG%"
  set "ENV_ERROR=1"
)

for /f "usebackq tokens=1,2 delims==" %%K in (`powershell -NoProfile -ExecutionPolicy Bypass -Command "$map = @{ PORT_BACKEND = %BACKEND_PORT%; PORT_FRONTEND = %FRONTEND_PORT%; PORT_AI = %AI_PORT% }; $conns = Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue; foreach ($k in $map.Keys) { $p = $map[$k]; $hit = $conns | Where-Object { $_.LocalPort -eq $p } | Select-Object -First 1; if ($hit) { $proc = Get-Process -Id $hit.OwningProcess -ErrorAction SilentlyContinue; $pname = if ($proc) { $proc.ProcessName } else { 'unknown' }; Write-Output ($k + '=BUSY:' + $hit.OwningProcess + ':' + $pname) } else { Write-Output ($k + '=FREE') } }"`) do (
  set "%%K=%%L"
)

if not "%PORT_BACKEND%"=="FREE" (
  echo [ERROR] Backend port %BACKEND_PORT% is already in use ^(%PORT_BACKEND%^).
  echo [INFO] Stop the existing backend before starting this managed session.
  echo [%DATE% %TIME%] [ERROR] Backend port %BACKEND_PORT% is already in use: %PORT_BACKEND% >> "%STARTUP_LOG%"
  exit /b 1
)
if not "%PORT_FRONTEND%"=="FREE" (
  echo [ERROR] Frontend port %FRONTEND_PORT% is already in use ^(%PORT_FRONTEND%^).
  echo [INFO] Stop the existing frontend before starting this managed session.
  echo [%DATE% %TIME%] [ERROR] Frontend port %FRONTEND_PORT% is already in use: %PORT_FRONTEND% >> "%STARTUP_LOG%"
  exit /b 1
)
if not "%PORT_AI%"=="FREE" (
  echo [ERROR] Face Service port %AI_PORT% is already in use ^(%PORT_AI%^).
  echo [INFO] Stop the existing Face Service before starting this managed session.
  echo [%DATE% %TIME%] [ERROR] Face Service port %AI_PORT% is already in use: %PORT_AI% >> "%STARTUP_LOG%"
  exit /b 1
)

if not "%PORT_BACKEND%"=="FREE" (
  powershell -NoProfile -ExecutionPolicy Bypass -Command "try { $r = Invoke-WebRequest -Uri '%BACKEND_HEALTH_URL%' -UseBasicParsing -TimeoutSec 2; exit 0 } catch { if ($_.Exception.Response -and [int]$_.Exception.Response.StatusCode -eq 503) { exit 0 }; try { $r2 = Invoke-WebRequest -Uri 'http://127.0.0.1:%BACKEND_PORT%/api/suc-khoe' -UseBasicParsing -TimeoutSec 2; exit 0 } catch { exit 1 } }" >nul 2>&1
  if errorlevel 1 (
    echo [ERROR] Port %BACKEND_PORT% is occupied by another process ^(%PORT_BACKEND%^).
    echo [%DATE% %TIME%] [ERROR] Port %BACKEND_PORT% conflict: %PORT_BACKEND% >> "%STARTUP_LOG%"
    exit /b 1
  ) else (
    set "BACKEND_RUNNING=1"
  )
)

if not "%PORT_FRONTEND%"=="FREE" (
  powershell -NoProfile -ExecutionPolicy Bypass -Command "try { $r = Invoke-WebRequest -Uri '%FRONTEND_URL%' -UseBasicParsing -TimeoutSec 2; if ($r.StatusCode -eq 200) { exit 0 } else { exit 1 } } catch { exit 1 }" >nul 2>&1
  if errorlevel 1 (
    echo [ERROR] Port %FRONTEND_PORT% is occupied by another process ^(%PORT_FRONTEND%^).
    echo [%DATE% %TIME%] [ERROR] Port %FRONTEND_PORT% conflict: %PORT_FRONTEND% >> "%STARTUP_LOG%"
    exit /b 1
  ) else (
    set "FRONTEND_RUNNING=1"
  )
)

if not "%PORT_AI%"=="FREE" (
  powershell -NoProfile -ExecutionPolicy Bypass -Command "try { $r = Invoke-WebRequest -Uri '%AI_HEALTH_URL%' -UseBasicParsing -TimeoutSec 2; if ($r.StatusCode -eq 200) { exit 0 } else { exit 1 } } catch { exit 1 }" >nul 2>&1
  if not errorlevel 1 (
    set "AI_RUNNING=1"
  )
)

if "%ENV_ERROR%"=="1" (
  echo [%DATE% %TIME%] [ERROR] Required startup dependencies are missing. >> "%STARTUP_LOG%"
  exit /b 1
)

echo [%DATE% %TIME%] [PASS] Environment OK (Node %NODE_VER%, AI_AVAILABLE=%AI_AVAILABLE%, BACKEND_RUNNING=%BACKEND_RUNNING%, FRONTEND_RUNNING=%FRONTEND_RUNNING%, AI_RUNNING=%AI_RUNNING%) >> "%STARTUP_LOG%"
exit /b 0
