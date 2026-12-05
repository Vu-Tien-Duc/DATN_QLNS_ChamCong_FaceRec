@echo off
rem ============================================================================
rem 02_start_minio.bat - Ensure MinIO is reachable; start local Compose service
rem ============================================================================

if not defined PROJECT_ROOT call "%~dp0config.bat"
set "MINIO_STARTED_HERE=0"

echo [%DATE% %TIME%] [STEP 2] Checking MinIO (%MINIO_ENDPOINT%:%MINIO_PORT%)... >> "%STARTUP_LOG%"

call :check_minio
if not errorlevel 1 (
  echo [%DATE% %TIME%] [PASS] MinIO is already reachable. >> "%STARTUP_LOG%"
  exit /b 0
)

if /i not "%MINIO_ENDPOINT%"=="localhost" if /i not "%MINIO_ENDPOINT%"=="127.0.0.1" if /i not "%MINIO_ENDPOINT%"=="::1" (
  echo [ERROR] MinIO is not reachable at %MINIO_HEALTH_URL%.
  echo [INFO] This endpoint is not local; start or repair the configured MinIO server.
  echo [%DATE% %TIME%] [ERROR] Remote MinIO is not reachable: %MINIO_HEALTH_URL% >> "%STARTUP_LOG%"
  exit /b 1
)

if /i "%MINIO_USE_SSL%"=="true" (
  echo [ERROR] Local MinIO Compose does not enable TLS. Set MINIO_USE_SSL=false or start the configured MinIO server.
  echo [%DATE% %TIME%] [ERROR] Local MinIO Compose cannot start with TLS enabled. >> "%STARTUP_LOG%"
  exit /b 1
)

where docker >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Docker is unavailable. Start Docker Desktop and retry.
  echo [%DATE% %TIME%] [ERROR] Docker command not found. >> "%STARTUP_LOG%"
  exit /b 1
)

docker info >nul 2>&1
if errorlevel 1 (
  echo [INFO] Docker Engine is stopped. Opening Docker Desktop and waiting for it to start...
  echo [%DATE% %TIME%] [INFO] Opening Docker Desktop because the Engine is stopped. >> "%STARTUP_LOG%"
  powershell -NoProfile -ExecutionPolicy Bypass -Command "$paths = @((Join-Path $env:ProgramFiles 'Docker\Docker\Docker Desktop.exe'), (Join-Path $env:LOCALAPPDATA 'Programs\Docker\Docker\Docker Desktop.exe')); $exe = $paths | Where-Object { Test-Path $_ } | Select-Object -First 1; if (-not $exe) { Write-Error 'Docker Desktop.exe was not found.'; exit 1 }; try { if (-not (Get-Process -Name 'Docker Desktop' -ErrorAction SilentlyContinue)) { Start-Process -FilePath $exe -ErrorAction Stop } } catch { Write-Error ('Could not open Docker Desktop: ' + $_.Exception.Message); exit 1 }; $deadline = [DateTime]::UtcNow.AddSeconds(180); do { & docker info > $null 2>&1; if ($LASTEXITCODE -eq 0) { exit 0 }; Start-Sleep -Seconds 3 } while ([DateTime]::UtcNow -lt $deadline); Write-Error 'Docker Engine did not become ready within 180 seconds.'; exit 2" > "%LOG_DIR%\docker_start.log" 2>&1
  if errorlevel 1 (
    echo [ERROR] Docker Engine did not start. Check startup\logs\docker_start.log.
    type "%LOG_DIR%\docker_start.log"
    echo [%DATE% %TIME%] [ERROR] Docker Engine startup failed. >> "%STARTUP_LOG%"
    exit /b 1
  )
)

pushd "%PROJECT_ROOT%"
docker compose -f docker-compose.minio.yml up -d minio > "%LOG_DIR%\minio.log" 2>&1
set "MINIO_START_EXIT=%ERRORLEVEL%"
popd
if not "%MINIO_START_EXIT%"=="0" (
  echo [ERROR] Could not start MinIO with Docker Compose.
  if exist "%LOG_DIR%\minio.log" type "%LOG_DIR%\minio.log"
  echo [%DATE% %TIME%] [ERROR] MinIO Compose startup failed. >> "%STARTUP_LOG%"
  exit /b 1
)
set "MINIO_STARTED_HERE=1"

powershell -NoProfile -ExecutionPolicy Bypass -Command "$deadline = [DateTime]::UtcNow.AddSeconds(90); do { try { $r = Invoke-WebRequest -Uri '%MINIO_HEALTH_URL%' -UseBasicParsing -TimeoutSec 3; if ($r.StatusCode -eq 200) { exit 0 } } catch {}; Start-Sleep -Seconds 2 } while ([DateTime]::UtcNow -lt $deadline); exit 1" >nul 2>&1
if errorlevel 1 (
  echo [ERROR] MinIO did not become ready at %MINIO_HEALTH_URL%.
  echo [INFO] Check startup\logs\minio.log and Docker Desktop.
  echo [%DATE% %TIME%] [ERROR] MinIO readiness timeout: %MINIO_HEALTH_URL% >> "%STARTUP_LOG%"
  exit /b 1
)

echo [%DATE% %TIME%] [PASS] MinIO is ready at %MINIO_HEALTH_URL%. >> "%STARTUP_LOG%"
exit /b 0

:check_minio
powershell -NoProfile -ExecutionPolicy Bypass -Command "try { $r = Invoke-WebRequest -Uri '%MINIO_HEALTH_URL%' -UseBasicParsing -TimeoutSec 3; if ($r.StatusCode -eq 200) { exit 0 } } catch {}; exit 1" >nul 2>&1
exit /b %ERRORLEVEL%
