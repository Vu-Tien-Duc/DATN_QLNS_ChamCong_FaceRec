@echo off
rem ============================================================================
rem STOP_SYSTEM.bat - Stop ONLY processes & local MinIO owned by Startup Session
rem ============================================================================

call "%~dp0config.bat"
node "%~dp0lib\processLifecycle.js" --stop
exit /b %ERRORLEVEL%
