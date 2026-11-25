' SpikerCode Desktop Silent Launcher (Installed)
Option Explicit
Dim shell, scriptDir, appRoot, env
Set shell = CreateObject("WScript.Shell")
scriptDir = Left(WScript.ScriptFullName, InStrRev(WScript.ScriptFullName, "\"))
appRoot = Left(scriptDir, Len(scriptDir) - Len("shortcuts\"))

Set env = shell.Environment("PROCESS")
env("HTTP_PROXY") = ""
env("HTTPS_PROXY") = ""
env("ALL_PROXY") = ""
env("LARPCODE_EGRESS") = "none"
env("LARPCODE_AUTO_ROTATE") = "0"
env("LARPCODE_FORCE_TOR") = "0"
env("OPENCODE_THEME") = "SpikerHak"
env("OPENCODE_TUI_THEME") = "SpikerHak"

shell.Run """" & appRoot & "electron\electron.exe"" """ & appRoot & "desktop-pkg""", 1, False
