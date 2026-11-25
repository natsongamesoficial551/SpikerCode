' SpikerCode Desktop Direct Launcher (Silent)
Option Explicit
Dim shell, fso, root, electronExe, desktopPkg
Set shell = CreateObject("WScript.Shell")

Set fso = CreateObject("Scripting.FileSystemObject")
root = fso.GetParentFolderName(fso.GetParentFolderName(WScript.ScriptFullName))
electronExe = fso.BuildPath(root, "electron\electron.exe")
desktopPkg = fso.BuildPath(root, "desktop-pkg")

shell.Run """" & electronExe & """ """ & desktopPkg & """", 1, False
