@echo off
REM ========================================================
REM SpikerCode Desktop Launcher - Pure ProtonVPN Mode
REM ========================================================
setlocal enabledelayedexpansion

set "ELECTRON=%~dp0..\electron\electron.exe"
set "PKG=%~dp0..\desktop-pkg"

if not exist "%ELECTRON%" (
  echo [SpikerCode] Erro: Executavel Electron nao encontrado!
  pause
  exit /b 1
)

if not exist "%PKG%" (
  echo [SpikerCode] Erro: Pacote do aplicativo nao encontrado!
  pause
  exit /b 1
)

set "HTTP_PROXY="
set "HTTPS_PROXY="
set "ALL_PROXY="
set "http_proxy="
set "https_proxy="
set "all_proxy="

set "LARPCODE_EGRESS=none"
set "LARPCODE_AUTO_ROTATE=0"
set "LARPCODE_FORCE_TOR=0"

set "XDG_DATA_HOME=%APPDATA%\ai.spikerhak.desktop\xdg\data"
set "XDG_CONFIG_HOME=%APPDATA%\ai.spikerhak.desktop\xdg\config"
set "XDG_CACHE_HOME=%APPDATA%\ai.spikerhak.desktop\xdg\cache"
set "XDG_STATE_HOME=%APPDATA%\ai.spikerhak.desktop\xdg\state"
set "OPENCODE_THEME=SpikerHak"
set "OPENCODE_TUI_THEME=SpikerHak"

title SpikerCode Desktop [ProtonVPN Mode]
start "" "%ELECTRON%" "%PKG%"
exit /b 0
