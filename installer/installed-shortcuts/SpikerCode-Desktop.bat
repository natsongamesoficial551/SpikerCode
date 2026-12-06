@echo off
REM SpikerCode Desktop Launcher (Installed)
setlocal
set "APP_ROOT=%~dp0.."
for %%I in ("%APP_ROOT%") do set "APP_ROOT=%%~fI"

set "HTTP_PROXY="
set "HTTPS_PROXY="
set "ALL_PROXY="
set "http_proxy="
set "https_proxy="
set "all_proxy="

set "LARPCODE_EGRESS=none"
set "LARPCODE_AUTO_ROTATE=0"
set "LARPCODE_FORCE_TOR=0"

set "XDG_DATA_HOME=%APPDATA%\ai.spikercode.desktop\xdg\data"
set "XDG_CONFIG_HOME=%APPDATA%\ai.spikercode.desktop\xdg\config"
set "XDG_CACHE_HOME=%APPDATA%\ai.spikercode.desktop\xdg\cache"
set "XDG_STATE_HOME=%APPDATA%\ai.spikercode.desktop\xdg\state"

if not exist "%XDG_DATA_HOME%" mkdir "%XDG_DATA_HOME%" >nul 2>&1
if not exist "%XDG_CONFIG_HOME%" mkdir "%XDG_CONFIG_HOME%" >nul 2>&1
if not exist "%XDG_CACHE_HOME%" mkdir "%XDG_CACHE_HOME%" >nul 2>&1
if not exist "%XDG_STATE_HOME%" mkdir "%XDG_STATE_HOME%" >nul 2>&1

set "OPENCODE_THEME=SpikerHak"
set "OPENCODE_TUI_THEME=SpikerHak"

start "" "%APP_ROOT%\electron\electron.exe" "%APP_ROOT%\desktop-pkg"
exit /b 0
