#define AppName "SpikerCode"
#define AppVersion "2.5.4"
#ifndef PayloadRoot
  #define PayloadRoot "..\build\payload"
#endif
[Setup]
#ifdef SpikerTestBuild
AppId={{E3E27095-A35B-4875-845B-05B8D6F2C252}
AppName=SpikerCode Release Test
OutputBaseFilename=SpikerCode-Test-{#AppVersion}-Setup
#else
AppId={{8F3A9C21-5D4E-4B7A-9C12-6E4F8A1B3D50}
AppName={#AppName}
OutputBaseFilename=SpikerCode-{#AppVersion}-Setup
#endif
AppVersion={#AppVersion}
AppVerName={#AppName} {#AppVersion}
AppPublisher=SpikerCode
AppUpdatesURL=https://github.com/natsongamesoficial551/SpikerCode/releases
DefaultDirName={autopf}\SpikerCode
DefaultGroupName=SpikerCode
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=dialog
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
Compression=lzma2/fast
SolidCompression=no
OutputDir=..\dist
SetupIconFile=..\shortcuts\icon.ico
UninstallDisplayIcon={app}\shortcuts\icon.ico
UninstallDisplayName=SpikerCode
WizardStyle=modern
ChangesEnvironment=yes
SetupLogging=yes
CloseApplications=yes
RestartApplications=no
AllowNoIcons=yes
[Languages]
Name: "brazilianportuguese"; MessagesFile: "compiler:Languages\BrazilianPortuguese.isl"
Name: "english"; MessagesFile: "compiler:Default.isl"
[Tasks]
Name: "desktopicon"; Description: "Criar atalho na Área de Trabalho"; Flags: checkedonce
Name: "addpath"; Description: "Adicionar SpikerCode CLI ao PATH"; Flags: checkedonce
[Files]
Source: "verify-warp.ps1"; Flags: dontcopy
Source: "{#PayloadRoot}\electron\*"; DestDir: "{app}\electron"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "{#PayloadRoot}\runtime\*"; DestDir: "{app}\runtime"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "{#PayloadRoot}\shortcuts\*"; DestDir: "{app}\shortcuts"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "{#PayloadRoot}\README.md"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#PayloadRoot}\LICENSE"; DestDir: "{app}"; Flags: ignoreversion
[Icons]
Name: "{group}\SpikerCode"; Filename: "{app}\shortcuts\SpikerCode.vbs"; WorkingDir: "{app}"; IconFilename: "{app}\shortcuts\icon.ico"; AppUserModelID: "ai.spikercode.desktop"
Name: "{group}\SpikerCode CLI"; Filename: "{app}\shortcuts\spikercode.cmd"; WorkingDir: "{%USERPROFILE}"; IconFilename: "{app}\shortcuts\icon.ico"
Name: "{autodesktop}\SpikerCode"; Filename: "{app}\shortcuts\SpikerCode.vbs"; WorkingDir: "{app}"; IconFilename: "{app}\shortcuts\icon.ico"; AppUserModelID: "ai.spikercode.desktop"; Tasks: desktopicon
[Run]
Filename: "{app}\runtime\node.exe"; Parameters: """{app}\runtime\initialize-profile.cjs"""; WorkingDir: "{app}"; StatusMsg: "Preparando AGENTS.md, agentes e skills..."; Flags: runhidden runasoriginaluser waituntilterminated
Filename: "{sys}\wscript.exe"; Parameters: """{app}\shortcuts\SpikerCode.vbs"""; WorkingDir: "{app}"; Description: "Abrir SpikerCode"; Flags: nowait postinstall skipifsilent
Filename: "{sys}\wscript.exe"; Parameters: """{app}\shortcuts\SpikerCode.vbs"""; WorkingDir: "{app}"; Flags: nowait runasoriginaluser skipifnotsilent; Check: IsSpikerUpdate
[Code]
const
  UninstallKey = 'Software\Microsoft\Windows\CurrentVersion\Uninstall\{8F3A9C21-5D4E-4B7A-9C12-6E4F8A1B3D50}_is1';
function OpenUpdateProcess(Access: LongWord; InheritHandle: Boolean; ProcessId: LongWord): THandle;
  external 'OpenProcess@kernel32.dll stdcall';
function WaitForUpdateProcess(Handle: THandle; Timeout: LongWord): LongWord;
  external 'WaitForSingleObject@kernel32.dll stdcall';
function CloseUpdateProcess(Handle: THandle): Boolean;
  external 'CloseHandle@kernel32.dll stdcall';
function SetEnvironmentVariable(Name, Value: String): Boolean;
  external 'SetEnvironmentVariableW@kernel32.dll stdcall';
function IsSpikerUpdate(): Boolean;
begin
  Result := WizardSilent and (ExpandConstant('{param:SPUPDATE|0}') = '1');
end;
function InitializeSetup(): Boolean;
var Existing: String; RegistryRoot: Integer; ProcessId: Integer; Handle: THandle;
begin
  Result := True;
  if not IsSpikerUpdate() then Exit;
  if IsAdminInstallMode then RegistryRoot := HKLM else RegistryRoot := HKCU;
  Result := RegQueryStringValue(RegistryRoot, UninstallKey, 'InstallLocation', Existing) and
    (CompareText(RemoveBackslashUnlessRoot(Existing), RemoveBackslashUnlessRoot(ExpandConstant('{param:DIR|}'))) = 0);
  if not Result then Exit;
  ProcessId := StrToIntDef(ExpandConstant('{param:UPDATEPID|0}'),0);
  Result := ProcessId > 0;
  if not Result then Exit;
  Handle := OpenUpdateProcess($00100000,False,ProcessId);
  if Handle <> 0 then begin
    try Result := WaitForUpdateProcess(Handle,20000)=0; finally CloseUpdateProcess(Handle); end;
  end;
end;
procedure StopService(Profile: String; CliPath: String; ConfigHome: String);
var PreviousState, PreviousConfig: String; ExitCode: Integer;
begin
  if not FileExists(CliPath) then Exit;
  PreviousState := GetEnv('XDG_STATE_HOME'); PreviousConfig := GetEnv('XDG_CONFIG_HOME');
  SetEnvironmentVariable('XDG_STATE_HOME',ExpandConstant('{userappdata}\')+Profile+'\xdg\state');
  SetEnvironmentVariable('XDG_CONFIG_HOME',ConfigHome);
  try
    Exec(CliPath,'service stop',ExpandConstant('{app}'),SW_HIDE,ewWaitUntilTerminated,ExitCode);
  finally
    SetEnvironmentVariable('XDG_STATE_HOME',PreviousState); SetEnvironmentVariable('XDG_CONFIG_HOME',PreviousConfig);
  end;
end;
function PrepareToInstall(var NeedsRestart: Boolean): String;
var WarpExitCode: Integer;
begin
  Result := '';
#ifndef SpikerTestBuild
  if not FileExists(ExpandConstant('{pf64}\Cloudflare\Cloudflare WARP\warp-cli.exe')) then begin
    try
      DownloadTemporaryFile('https://downloads.cloudflareclient.com/v1/download/windows/ga', 'Cloudflare-WARP.msi', '', nil);
      ExtractTemporaryFile('verify-warp.ps1');
      if not Exec(ExpandConstant('{sys}\WindowsPowerShell\v1.0\powershell.exe'),
        '-NoProfile -NonInteractive -ExecutionPolicy RemoteSigned -File "'+ExpandConstant('{tmp}\verify-warp.ps1')+'" -Installer "'+ExpandConstant('{tmp}\Cloudflare-WARP.msi')+'"',
        ExpandConstant('{tmp}'),SW_HIDE,ewWaitUntilTerminated,WarpExitCode) then
        RaiseException('Não foi possível verificar a assinatura do WARP.');
      if WarpExitCode<>0 then RaiseException('A assinatura do instalador WARP não foi aprovada.');
      if not ShellExec('runas',ExpandConstant('{sys}\msiexec.exe'),
        '/i "'+ExpandConstant('{tmp}\Cloudflare-WARP.msi')+'" /passive /norestart REBOOT=ReallySuppress',
        ExpandConstant('{tmp}'),SW_HIDE,ewWaitUntilTerminated,WarpExitCode) then
        RaiseException('Não foi possível iniciar a instalação do Cloudflare WARP.');
      if (WarpExitCode<>0) and (WarpExitCode<>3010) then
        RaiseException('A instalação do WARP falhou: MSI '+IntToStr(WarpExitCode));
      if not FileExists(ExpandConstant('{pf64}\Cloudflare\Cloudflare WARP\warp-cli.exe')) then
        RaiseException('O instalador terminou, mas warp-cli.exe não foi encontrado.');
      if WarpExitCode=3010 then NeedsRestart := True;
    except
      Result := GetExceptionMessage;
      Exit;
    end;
  end;
#endif
#ifndef SpikerTestBuild
  StopService('ai.spikercode.desktop',ExpandConstant('{app}\desktop-pkg\resources\opencode-cli.exe'),ExpandConstant('{userappdata}\ai.spikercode.desktop\xdg\config'));
  StopService('ai.spikercode.desktop.dev',ExpandConstant('{app}\desktop-pkg\resources\opencode-cli.exe'),ExpandConstant('{userappdata}\ai.spikercode.desktop.dev\xdg\config'));
  StopService('ai.spikercode.desktop',ExpandConstant('{app}\electron\resources\opencode-cli.exe'),ExpandConstant('{%USERPROFILE}\.config'));
#endif
end;
procedure CurStepChanged(Step: TSetupStep);
var Mode, Paths, Shortcuts, Key: String; Root: Integer;
begin
  if Step<>ssPostInstall then Exit;
  if IsAdminInstallMode then Mode:='allusers' else Mode:='currentuser';
  SaveStringToFile(ExpandConstant('{app}\spikercode-install-scope.txt'),Mode,False);
  if WizardIsTaskSelected('addpath') then begin
    if IsAdminInstallMode then begin Root:=HKLM; Key:='SYSTEM\CurrentControlSet\Control\Session Manager\Environment'; end
    else begin Root:=HKCU; Key:='Environment'; end;
    Shortcuts:=ExpandConstant('{app}\shortcuts');
    if RegQueryStringValue(Root,Key,'Path',Paths) then begin
      if Pos(Lowercase(Shortcuts),Lowercase(Paths))=0 then begin
        if (Length(Paths)>0) and (Paths[Length(Paths)]<>';') then Paths:=Paths+';';
        RegWriteExpandStringValue(Root,Key,'Path',Paths+Shortcuts);
      end;
    end;
  end;
end;
