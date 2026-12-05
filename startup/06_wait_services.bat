@echo off
rem ============================================================================
rem 06_wait_services.bat - Poll Backend, DB, Frontend, MinIO (and AI warmup)
rem ============================================================================

if not defined PROJECT_ROOT call "%~dp0config.bat"

echo [%DATE% %TIME%] [STEP 7] Polling service readiness (timeout=%WAIT_TIMEOUT_SEC%s)... >> "%STARTUP_LOG%"

powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$timeout = %WAIT_TIMEOUT_SEC%; " ^
  "$pollMs = %POLL_INTERVAL_SEC% * 1000; " ^
  "$sw = [System.Diagnostics.Stopwatch]::StartNew(); " ^
  "$backendOk = $false; $dbOk = $false; $dataProbeOk = $false; $frontendOk = $false; $minioOk = $false; $aiOk = $false; " ^
  "$lastBackendErr = 'Backend not responding'; " ^
  "$coreReadyAt = $null; " ^
  "while ($sw.Elapsed.TotalSeconds -lt $timeout) { " ^
  "  if (-not $backendOk -or -not $dbOk) { " ^
  "    try { " ^
  "      $resp = Invoke-WebRequest -Uri '%BACKEND_HEALTH_URL%' -UseBasicParsing -TimeoutSec 3; " ^
  "      $json = $resp.Content | ConvertFrom-Json; " ^
  "      if ($resp.StatusCode -eq 200 -and $json.status -eq 'OK' -and $json.database -eq 'CONNECTED') { " ^
  "        $backendOk = $true; $dbOk = $true; " ^
  "      } else { " ^
  "        $lastBackendErr = 'Backend responded with status=' + $json.status + ', database=' + $json.database; " ^
  "      } " ^
  "    } catch { " ^
  "      if ($_.Exception.Response) { " ^
  "        $code = [int]$_.Exception.Response.StatusCode; " ^
  "        if ($code -eq 503) { $backendOk = $true; $dbOk = $false; $lastBackendErr = 'Backend is up (503) but Database is DISCONNECTED'; } " ^
  "        else { $lastBackendErr = 'Backend HTTP error ' + $code; } " ^
  "      } else { " ^
  "        $lastBackendErr = 'Backend is not responding on port %BACKEND_PORT%'; " ^
  "      } " ^
  "    } " ^
  "  } " ^
  "  if ($backendOk -and $dbOk -and -not $dataProbeOk) { " ^
  "    try { " ^
  "      $probe = Invoke-WebRequest -Uri '%BACKEND_DATA_PROBE_URL%' -UseBasicParsing -TimeoutSec 3; " ^
  "      $pJson = $probe.Content | ConvertFrom-Json; " ^
  "      if ($probe.StatusCode -eq 200 -and $pJson.success -eq $true) { $dataProbeOk = $true; } " ^
  "    } catch { $lastBackendErr = 'Backend health OK but data query probe failed'; } " ^
  "  } " ^
  "  if (-not $frontendOk) { " ^
  "    try { " ^
  "      $fe = Invoke-WebRequest -Uri '%FRONTEND_URL%' -UseBasicParsing -TimeoutSec 3; " ^
  "      if ($fe.StatusCode -eq 200 -and $fe.Content -match 'root') { $frontendOk = $true; } " ^
  "    } catch {} " ^
  "  } " ^
  "  if (-not $minioOk) { " ^
  "    try { " ^
  "      $minio = Invoke-WebRequest -Uri '%MINIO_HEALTH_URL%' -UseBasicParsing -TimeoutSec 3; " ^
  "      if ($minio.StatusCode -eq 200) { $minioOk = $true; } " ^
  "    } catch {} " ^
  "  } " ^
  "  if (-not $aiOk) { " ^
  "    try { " ^
  "      $ai = Invoke-WebRequest -Uri '%AI_HEALTH_URL%' -UseBasicParsing -TimeoutSec 2; " ^
  "      $aiJson = $ai.Content | ConvertFrom-Json; " ^
  "      if ($ai.StatusCode -eq 200 -and $aiJson.ready -eq $true) { $aiOk = $true; } " ^
  "    } catch {} " ^
  "  } " ^
  "  if ($backendOk -and $dbOk -and $dataProbeOk -and $frontendOk -and $minioOk) { " ^
  "    if ($aiOk) { break; } " ^
  "    if ($null -eq $coreReadyAt) { $coreReadyAt = $sw.Elapsed.TotalSeconds; } " ^
  "    if (($sw.Elapsed.TotalSeconds - $coreReadyAt) -ge 4) { break; } " ^
  "  } " ^
  "  Start-Sleep -Milliseconds $pollMs; " ^
  "} " ^
  "if (-not ($backendOk -and $dbOk -and $dataProbeOk)) { " ^
  "  Write-Output ('ERROR|' + $lastBackendErr); " ^
  "  exit 1; " ^
  "} " ^
  "if (-not $frontendOk) { " ^
  "  Write-Output 'ERROR|Frontend is not responding on port %FRONTEND_PORT%'; " ^
  "  exit 2; " ^
  "} " ^
  "if (-not $minioOk) { " ^
  "  Write-Output 'ERROR|MinIO is not responding at %MINIO_HEALTH_URL%'; " ^
  "  exit 3; " ^
  "} " ^
  "$aiState = if ($aiOk) { 'READY' } else { 'WARMING_UP' }; " ^
  "Write-Output ('OK|' + [math]::Round($sw.Elapsed.TotalSeconds, 1) + '|' + $aiState); " ^
  "exit 0" > "%LOG_DIR%\wait_result.tmp" 2>&1

set "WAIT_EXIT=%ERRORLEVEL%"
set "WAIT_KIND="
set "WAIT_ARG1="
set "WAIT_ARG2="
if exist "%LOG_DIR%\wait_result.tmp" (
  for /f "usebackq tokens=1,2,3 delims=|" %%A in ("%LOG_DIR%\wait_result.tmp") do (
    set "WAIT_KIND=%%A"
    set "WAIT_ARG1=%%B"
    set "WAIT_ARG2=%%C"
  )
  del "%LOG_DIR%\wait_result.tmp" >nul 2>&1
)

if "%WAIT_EXIT%"=="1" (
  echo [ERROR] %WAIT_ARG1%
  echo [INFO] Check logs/backend.log
  echo [INFO] Website will not be opened.
  echo [%DATE% %TIME%] [FAIL] %WAIT_KIND%: %WAIT_ARG1% >> "%STARTUP_LOG%"
  exit /b 1
)

if "%WAIT_EXIT%"=="2" (
  echo [ERROR] %WAIT_ARG1%
  echo [INFO] Check logs/frontend.log
  echo [INFO] Website will not be opened.
  echo [%DATE% %TIME%] [FAIL] %WAIT_KIND%: %WAIT_ARG1% >> "%STARTUP_LOG%"
  exit /b 1
)

if "%WAIT_EXIT%"=="3" (
  echo [ERROR] %WAIT_ARG1%
  echo [INFO] Check startup\logs\minio.log and Docker Desktop.
  echo [INFO] Website will not be opened.
  echo [%DATE% %TIME%] [FAIL] %WAIT_KIND%: %WAIT_ARG1% >> "%STARTUP_LOG%"
  exit /b 1
)

if not "%WAIT_EXIT%"=="0" (
  echo [ERROR] Readiness verification failed unexpectedly.
  echo [INFO] Check logs/startup.log
  echo [INFO] Website will not be opened.
  echo [%DATE% %TIME%] [FAIL] Readiness check exited with %WAIT_EXIT%: %WAIT_KIND% %WAIT_ARG1% >> "%STARTUP_LOG%"
  exit /b 1
)

set "WAIT_STATUS=%WAIT_KIND%"
set "WAIT_ELAPSED=%WAIT_ARG1%"
set "AI_READY_STATE=%WAIT_ARG2%"

echo [%DATE% %TIME%] [PASS] All core services ready in %WAIT_ELAPSED%s (AI=%AI_READY_STATE%). >> "%STARTUP_LOG%"
exit /b 0
