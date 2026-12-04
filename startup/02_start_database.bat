@echo off
rem ============================================================================
rem 02_start_database.bat - Verify SQL Server service and live DB connectivity
rem ============================================================================

if not defined PROJECT_ROOT call "%~dp0config.bat"

echo [%DATE% %TIME%] [STEP 2] Checking Database (%DB_HOST% / %DB_NAME%)... >> "%STARTUP_LOG%"

rem Check local Windows SQL Server service first if DB_HOST is localhost/127.0.0.1
if /i "%DB_HOST%"=="localhost" goto :check_local_service
if "%DB_HOST%"=="127.0.0.1" goto :check_local_service
goto :test_db_connection

:check_local_service
set "SQL_SVC=MSSQLSERVER"
if defined DB_INSTANCE set "SQL_SVC=MSSQL$%DB_INSTANCE%"

powershell -NoProfile -ExecutionPolicy Bypass -Command "$svcName = '%SQL_SVC%'; $svc = Get-Service -Name $svcName -ErrorAction SilentlyContinue; if (-not $svc) { $svc = Get-Service -Name 'MSSQL*' -ErrorAction SilentlyContinue | Select-Object -First 1 }; if (-not $svc) { exit 0 }; if ($svc.Status -eq 'Running') { if ('%DB_INSTANCE%' -ne '') { $br = Get-Service -Name 'SQLBrowser' -ErrorAction SilentlyContinue; if ($br -and $br.Status -ne 'Running') { try { Start-Service -Name 'SQLBrowser' -ErrorAction Stop } catch {} } }; exit 0 }; try { Start-Service -Name $svc.Name -ErrorAction Stop; $svc.WaitForStatus('Running', (New-TimeSpan -Seconds 15)); if ('%DB_INSTANCE%' -ne '') { $br = Get-Service -Name 'SQLBrowser' -ErrorAction SilentlyContinue; if ($br -and $br.Status -ne 'Running') { Start-Service -Name 'SQLBrowser' -ErrorAction SilentlyContinue } }; exit 0 } catch { Write-Output ('SERVICE_START_FAIL:' + $svc.Name + ':' + $_.Exception.Message); exit 2 }" > "%LOG_DIR%\db_check.tmp" 2>&1

if errorlevel 2 (
  echo [ERROR] SQL Server service ^(%SQL_SVC%^) is stopped and could not be started automatically.
  echo [INFO] Please start SQL Server ^(%SQL_SVC%^) as Administrator and retry.
  type "%LOG_DIR%\db_check.tmp" >> "%STARTUP_LOG%"
  del "%LOG_DIR%\db_check.tmp" >nul 2>&1
  exit /b 1
)
if exist "%LOG_DIR%\db_check.tmp" del "%LOG_DIR%\db_check.tmp" >nul 2>&1

:test_db_connection
pushd "%PROJECT_ROOT%"
node -e "require('dotenv').config({quiet:true}); const {sequelize}=require('./server/config/db'); sequelize.authenticate().then(()=>process.exit(0)).catch(e=>{console.error('[DB]', e.message); process.exit(1);});" > "%LOG_DIR%\db_check.tmp" 2>&1
set "DB_EXIT=%ERRORLEVEL%"
popd

if not "%DB_EXIT%"=="0" (
  echo [ERROR] Cannot connect to SQL Server database ^(%DB_NAME%^).
  type "%LOG_DIR%\db_check.tmp"
  echo [%DATE% %TIME%] [ERROR] Database connection failed: >> "%STARTUP_LOG%"
  type "%LOG_DIR%\db_check.tmp" >> "%STARTUP_LOG%"
  del "%LOG_DIR%\db_check.tmp" >nul 2>&1
  exit /b 1
)

if exist "%LOG_DIR%\db_check.tmp" del "%LOG_DIR%\db_check.tmp" >nul 2>&1
echo [%DATE% %TIME%] [PASS] Database connected (%DB_NAME%). >> "%STARTUP_LOG%"
exit /b 0
