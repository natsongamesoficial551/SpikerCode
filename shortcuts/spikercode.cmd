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
set "LARPCODE_EGRESS=none"
set "LARPCODE_AUTO_ROTATE=0"
set "LARPCODE_FORCE_TOR=0"

set "XDG_DATA_HOME=%APPDATA%\ai.spikercode.desktop\xdg\data"
set "XDG_CONFIG_HOME=%APPDATA%\ai.spikercode.desktop\xdg\config"
set "XDG_CACHE_HOME=%APPDATA%\ai.spikercode.desktop\xdg\cache"
set "XDG_STATE_HOME=%APPDATA%\ai.spikercode.desktop\xdg\state"
if not defined OPENCODE_CONFIG set "OPENCODE_CONFIG=%APP_ROOT%\desktop-pkg\resources\spiker-model-catalog.json"
set "OPENCODE_THEME=SpikerHak"
set "OPENCODE_TUI_THEME=SpikerHak"

title SpikerCode CLI [SpikerHak]
"%CLI%" %*
exit /b %ERRORLEVEL%
