@echo off
REM ========================================================
REM SpikerCode CLI Launcher - SpikerHak Cyber Edition
REM ========================================================
setlocal enabledelayedexpansion

set "APP_ROOT=%~dp0.."
for %%I in ("%APP_ROOT%") do set "APP_ROOT=%%~fI"

set "CLI=%APP_ROOT%\desktop-pkg\resources\spikercode-cli.exe"

if not exist "%CLI%" (
  set "CLI=%APP_ROOT%\desktop-pkg\resources\opencode-cli.exe"
)

if not exist "%CLI%" (
  echo SpikerCode CLI nao foi encontrado!
  pause
  exit /b 1
)

set "HTTP_PROXY="
set "HTTPS_PROXY="
set "ALL_PROXY="

set "XDG_DATA_HOME=%APPDATA%\ai.spikercode.desktop\xdg\data"
set "XDG_CONFIG_HOME=%APPDATA%\ai.spikercode.desktop\xdg\config"
set "XDG_CACHE_HOME=%APPDATA%\ai.spikercode.desktop\xdg\cache"
set "XDG_STATE_HOME=%APPDATA%\ai.spikercode.desktop\xdg\state"
if not defined OPENCODE_DB if exist "%XDG_DATA_HOME%\opencode\opencode-local.db" set "OPENCODE_DB=%XDG_DATA_HOME%\opencode\opencode-local.db"
if not defined OPENCODE_CONFIG set "OPENCODE_CONFIG=%APP_ROOT%\desktop-pkg\resources\spiker-model-catalog.json"
set "OPENCODE_THEME=SpikerHak"
set "OPENCODE_TUI_THEME=SpikerHak"

REM Keep the SpikerCode service separate from the default OpenCode CLI service.
if not exist "%XDG_CONFIG_HOME%\opencode\service.json" (
  "%CLI%" service set port 3086
  if errorlevel 1 exit /b 1
)

title SpikerCode CLI [SpikerHak]
"%CLI%" %*
exit /b %ERRORLEVEL%
