@echo off
rem ============================================================================
rem 01_check_environment.bat - Validate runtimes, folders, .env, and ports
rem ============================================================================

if not defined PROJECT_ROOT call "%~dp0config.bat"

where node >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Node.js is not installed or not in PATH.
  echo [%DATE% %TIME%] [ERROR] Node.js not found. >> "%STARTUP_LOG%"
  exit /b 1
)

node "%~dp0lib\portAndEnvCheck.js"
if errorlevel 1 (
  echo [INFO] Stop conflicting service or install missing dependencies before starting.
  exit /b 1
)

exit /b 0
