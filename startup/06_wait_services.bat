@echo off
rem ============================================================================
rem 06_wait_services.bat - Poll Backend, DB, Frontend, MinIO (and AI warmup)
rem ============================================================================

if not defined PROJECT_ROOT call "%~dp0config.bat"

node "%~dp0wait-services.js" > "%LOG_DIR%\wait_result.tmp" 2>&1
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

if "%WAIT_EXIT%"=="0" (
  set "WAIT_STATUS=%WAIT_KIND%"
  set "WAIT_ELAPSED=%WAIT_ARG1%"
  set "AI_READY_STATE=%WAIT_ARG2%"
  exit /b 0
)

if "%WAIT_ARG1%"=="" set "WAIT_ARG1=Readiness verification failed (exit %WAIT_EXIT%)."
echo [ERROR] %WAIT_ARG1%
if "%WAIT_EXIT%"=="1" echo [INFO] Check startup\logs\backend.log
if "%WAIT_EXIT%"=="2" echo [INFO] Check startup\logs\frontend.log
if "%WAIT_EXIT%"=="3" echo [INFO] Check startup\logs\minio.log and Docker Desktop.
echo [INFO] Website will not be opened.
exit /b 1
