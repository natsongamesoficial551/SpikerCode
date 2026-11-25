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
set "OPENCODE_THEME=SpikerHak"
set "OPENCODE_TUI_THEME=SpikerHak"

start "" "%APP_ROOT%\electron\electron.exe" "%APP_ROOT%\desktop-pkg"
exit /b 0
