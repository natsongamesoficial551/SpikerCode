@echo off
setlocal
"%~dp0..\runtime\node.exe" "%~dp0..\runtime\launch-cli.cjs" %*
exit /b %ERRORLEVEL%
