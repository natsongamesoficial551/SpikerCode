@echo off
setlocal
set "SPIKERCODE_INSTALL_ROOT=%~dp0.."
for %%I in ("%SPIKERCODE_INSTALL_ROOT%") do set "SPIKERCODE_INSTALL_ROOT=%%~fI"
start "" "%SPIKERCODE_INSTALL_ROOT%\electron\SpikerCode.exe"
