; SpikerCode V1 Custom Installer (Inno Setup 6)
; Suporta: Instalacao para Todos os Usuarios ou Apenas para Mim,
; Termos de Uso, Guia Rapido, Reparo/Reinstalacao, Desinstalacao limpa e Logo oficial.

#define AppName      "SpikerCode"
#define AppVersion   "2.2.12"
#define AppPublisher "SpikerCode"
#define AppURL       "https://discord.gg/m5DtUxqvQv"

; Update the pinned release and both digests together.
#define ProtonRelease "https://github.com/ProtonVPN/win-app/releases/download/v5.1.10/"
#define ProtonX64 "ProtonVPN_v5.1.10_x64.exe"
#define ProtonArm64 "ProtonVPN_v5.1.10_arm64.exe"
#define ProtonX64SHA "67ee2e03322abc313430c0aeb2702db5ab09b070cd7e97c4636b44523589cf56"
#define ProtonArm64SHA "95d843bb92058878f781a9c906c91c299397982d980d26444c91090f3ff6869b"
[Setup]
#ifdef SpikerSignedBuild
SignTool=spikercode
SignedUninstaller=yes
#endif
AppId={{8F3A9C21-5D4E-4B7A-9C12-6E4F8A1B3D50}
AppName={#AppName}
AppVersion={#AppVersion}
AppVerName={#AppName} {#AppVersion}
AppPublisher={#AppPublisher}
AppPublisherURL={#AppURL}
AppSupportURL={#AppURL}
AppUpdatesURL=https://github.com/natsongamesoficial551/SpikerCode/releases

; Pergunta ao usuario se deseja instalar para "Todos os usuarios" ou "Apenas para mim"
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=dialog

DefaultDirName={autopf}\{#AppName}
DefaultGroupName={#AppName}
AllowNoIcons=yes
DisableProgramGroupPage=no
DisableDirPage=no
DisableReadyPage=no

; Termos de Uso e Guia Rapido
LicenseFile=TERMOS.txt
InfoBeforeFile=GUIA.txt
InfoAfterFile=GUIA.txt

; Visual e Icones personalizados
SetupIconFile=..\shortcuts\icon.ico
UninstallDisplayIcon={app}\shortcuts\icon.ico
UninstallDisplayName={#AppName}
WizardStyle=modern
WizardImageFile=wizard-sidebar.bmp
WizardSmallImageFile=wizard-small.bmp

; Saida e compressao (fast para nao estourar memoria/disco durante build)
OutputDir=dist
OutputBaseFilename=SpikerCode-{#AppVersion}-Setup
Compression=lzma2/fast
SolidCompression=no
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
ChangesEnvironment=yes
SetupLogging=yes

[Languages]
Name: "brazilianportuguese"; MessagesFile: "compiler:Languages\BrazilianPortuguese.isl"
Name: "english"; MessagesFile: "compiler:Default.isl"

[CustomMessages]
brazilianportuguese.ProtonTask=Instalar o Proton VPN se necessário e abrir junto com o SpikerCode
english.ProtonTask=Install Proton VPN if needed and open it with SpikerCode
brazilianportuguese.ProtonDownload=Baixando o instalador oficial do Proton VPN...
english.ProtonDownload=Downloading the official Proton VPN installer...
brazilianportuguese.ProtonFallback=O SpikerCode foi instalado. Para concluir a configuração da VPN, instale o Proton VPN pelo site oficial.
english.ProtonFallback=SpikerCode was installed. To finish VPN setup, install Proton VPN from the official website.
brazilianportuguese.WarpTask=Instalar Cloudflare WARP se necessário (para rotação IPv6)
english.WarpTask=Install Cloudflare WARP if needed (for IPv6 rotation)
[Tasks]
Name: "desktopicon"; Description: "Criar atalho na Área de Trabalho"; GroupDescription: "Atalhos adicionais:"; Flags: checkedonce
Name: "addpath"; Description: "Adicionar 'spikercode' (CLI) ao PATH do terminal"; GroupDescription: "Terminal:"; Flags: checkedonce

Name: "protonvpn"; Description: "{cm:ProtonTask}"; Flags: unchecked
Name: "warp"; Description: "{cm:WarpTask}"; Flags: unchecked
[InstallDelete]
; Limpa arquivos antigos do app ao reparar/reinstalar sem apagar dados do usuario em %APPDATA%
Type: filesandordirs; Name: "{app}\desktop-pkg\out"

Type: files; Name: "{app}\proton-vpn.enabled"
[Files]
; Pacote principal do SpikerCode
Source: "..\desktop-pkg\*"; DestDir: "{app}\desktop-pkg"; Flags: ignoreversion recursesubdirs createallsubdirs
; Runtime Electron completo e auto-contido
Source: "..\electron\*"; DestDir: "{app}\electron"; Flags: ignoreversion recursesubdirs createallsubdirs
; Dependencias nativas (curl-impersonate, tor, etc)
Source: "..\deps\*"; DestDir: "{app}\deps"; Flags: ignoreversion recursesubdirs createallsubdirs
; Rotacionador ProtonVPN e Temas
Source: "..\core\*"; DestDir: "{app}\core"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "..\themes\*"; DestDir: "{app}\themes"; Flags: ignoreversion recursesubdirs createallsubdirs
; Atalhos portateis da instalacao + CLI + icone
Source: "installed-shortcuts\SpikerCode-Desktop.bat"; DestDir: "{app}\shortcuts"; Flags: ignoreversion
Source: "installed-shortcuts\SpikerCode.vbs"; DestDir: "{app}\shortcuts"; Flags: ignoreversion
Source: "..\shortcuts\spikercode.cmd"; DestDir: "{app}\shortcuts"; Flags: ignoreversion
Source: "..\shortcuts\icon.ico"; DestDir: "{app}\shortcuts"; Flags: ignoreversion
; Documentacao (Termos e Guia)
Source: "TERMOS.txt"; DestDir: "{app}"; Flags: ignoreversion
Source: "GUIA.txt"; DestDir: "{app}"; Flags: ignoreversion

Source: "proton-vpn.enabled"; DestDir: "{app}"; Tasks: protonvpn; Flags: ignoreversion
[Icons]
Name: "{group}\{#AppName}"; Filename: "{app}\shortcuts\SpikerCode.vbs"; IconFilename: "{app}\shortcuts\icon.ico"; WorkingDir: "{app}"; AppUserModelID: "SpikerHak.SpikerCode.Desktop"
Name: "{group}\{#AppName} CLI"; Filename: "{app}\shortcuts\spikercode.cmd"; IconFilename: "{app}\shortcuts\icon.ico"; WorkingDir: "{app}"
Name: "{group}\Guia Rápido"; Filename: "{app}\GUIA.txt"
Name: "{group}\Desinstalar {#AppName}"; Filename: "{uninstallexe}"
Name: "{autodesktop}\{#AppName}"; Filename: "{app}\shortcuts\SpikerCode.vbs"; IconFilename: "{app}\shortcuts\icon.ico"; WorkingDir: "{app}"; AppUserModelID: "SpikerHak.SpikerCode.Desktop"; Tasks: desktopicon

[UninstallDelete]
Type: files; Name: "{app}\spikercode-install-scope.txt"

[Run]
Filename: "{sys}\wscript.exe"; Parameters: """{app}\shortcuts\SpikerCode.vbs"""; WorkingDir: "{app}"; Description: "Iniciar o {#AppName} agora"; Flags: nowait postinstall skipifsilent
Filename: "{sys}\wscript.exe"; Parameters: """{app}\shortcuts\SpikerCode.vbs"""; WorkingDir: "{app}"; Flags: nowait runasoriginaluser skipifnotsilent; Check: IsSpikerUpdate

[Code]
const
  SpikerUninstallKey = 'Software\Microsoft\Windows\CurrentVersion\Uninstall\{8F3A9C21-5D4E-4B7A-9C12-6E4F8A1B3D50}_is1';
  SynchronizeAccess = $00100000;
  WaitObjectSignaled = 0;

function OpenUpdateProcess(DesiredAccess: LongWord; InheritHandle: Boolean; ProcessId: LongWord): THandle;
  external 'OpenProcess@kernel32.dll stdcall';
function WaitForUpdateProcess(Handle: THandle; Timeout: LongWord): LongWord;
  external 'WaitForSingleObject@kernel32.dll stdcall';
function CloseUpdateProcess(Handle: THandle): Boolean;
  external 'CloseHandle@kernel32.dll stdcall';

function IsSpikerUpdate(): Boolean;
begin
  Result := WizardSilent and (ExpandConstant('{param:SPUPDATE|0}') = '1');
end;

function WaitForSpikerExit(): Boolean;
var
  ProcessId: Integer;
  Handle: THandle;
begin
  ProcessId := StrToIntDef(ExpandConstant('{param:UPDATEPID|0}'), 0);
  Result := ProcessId > 0;
  if not Result then
    Exit;
  Handle := OpenUpdateProcess(SynchronizeAccess, False, ProcessId);
  if Handle <> 0 then
  begin
    try
      Result := WaitForUpdateProcess(Handle, 20000) = WaitObjectSignaled;
    finally
      CloseUpdateProcess(Handle);
    end;
  end;
end;

function SetEnvironmentVariable(Name, Value: String): Boolean;
  external 'SetEnvironmentVariableW@kernel32.dll stdcall';

procedure StopSpikerService(Profile: String);
var
  CliPath, StateHome, PreviousStateHome: String;
  ResultCode: Integer;
begin
  CliPath := ExpandConstant('{app}\desktop-pkg\resources\opencode-cli.exe');
  StateHome := ExpandConstant('{userappdata}\') + Profile + '\xdg\state';
  if not FileExists(CliPath) or (not FileExists(StateHome + '\opencode\service-local.json') and
    not FileExists(StateHome + '\opencode\service.json')) then
    Exit;
  PreviousStateHome := GetEnv('XDG_STATE_HOME');
  if not SetEnvironmentVariable('XDG_STATE_HOME', StateHome) then
    Exit;
  try
    if not Exec(CliPath,
      'service stop', ExpandConstant('{app}'), SW_HIDE, ewWaitUntilTerminated, ResultCode) then
      Log('SpikerCode: failed to launch service stop for ' + Profile + ': ' + SysErrorMessage(ResultCode))
    else if ResultCode <> 0 then
      Log('SpikerCode: service stop for ' + Profile + ' returned ' + IntToStr(ResultCode))
    else
      Log('SpikerCode: service stopped for ' + Profile);
  finally
    SetEnvironmentVariable('XDG_STATE_HOME', PreviousStateHome);
  end;
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
begin
  Result := '';
  StopSpikerService('ai.spikercode.desktop.dev');
  StopSpikerService('ai.spikercode.desktop');
end;

// Modo Reparo: se ja estiver instalado, avisa e permite reparar/atualizar mantendo dados
function InitializeSetup(): Boolean;
var
  ExistingDir: String;
  Choice: Integer;
  RegistryRoot: Integer;
begin
  Result := True;
  if IsSpikerUpdate() then
  begin
    if IsAdminInstallMode then
      RegistryRoot := HKLM
    else
      RegistryRoot := HKCU;
    Result := RegQueryStringValue(RegistryRoot, SpikerUninstallKey, 'InstallLocation', ExistingDir) and
      (CompareText(RemoveBackslashUnlessRoot(ExistingDir),
        RemoveBackslashUnlessRoot(ExpandConstant('{param:DIR|}'))) = 0) and
      WaitForSpikerExit();
    if not Result then
      Log('SpikerCode update: installation directory mismatch or desktop did not exit.');
    Exit;
  end;
  if RegQueryStringValue(HKCU, 'Software\Microsoft\Windows\CurrentVersion\Uninstall\{8F3A9C21-5D4E-4B7A-9C12-6E4F8A1B3D50}_is1', 'InstallLocation', ExistingDir) or
     RegQueryStringValue(HKLM, 'Software\Microsoft\Windows\CurrentVersion\Uninstall\{8F3A9C21-5D4E-4B7A-9C12-6E4F8A1B3D50}_is1', 'InstallLocation', ExistingDir) then
  begin
    Choice := SuppressibleMsgBox('O SpikerCode já está instalado em:' + #13#10 + ExistingDir + #13#10#13#10 +
                     'Deseja REPARAR / ATUALIZAR a instalação atual (seus chats e configurações serão mantidos)?',
                     mbConfirmation, MB_YESNO, IDYES);
    if Choice = IDNO then
      Result := False;
  end;
end;

function WarpInstalled(): Boolean;
begin
  Result := FileExists(ExpandConstant('{commonpf64}\Cloudflare\Cloudflare WARP\warp-cli.exe')) or
    FileExists(ExpandConstant('{commonpf64}\Cloudflare\Cloudflare WARP\warp-svc.exe')) or
    FileExists(ExpandConstant('{commonpf32}\Cloudflare\Cloudflare WARP\warp-cli.exe')) or
    FileExists(ExpandConstant('{commonpf32}\Cloudflare\Cloudflare WARP\warp-svc.exe'));
end;

procedure InstallCloudflareWarp();
var
  MsiPath: String;
  ResultCode: Integer;
begin
  if WizardSilent or not WizardIsTaskSelected('warp') or WarpInstalled() then
    Exit;

  MsiPath := ExpandConstant('{app}\deps\Cloudflare_WARP_2026.8.2115.0.msi');
  if FileExists(MsiPath) then
  begin
    ShellExec('runas', 'msiexec.exe', '/i "' + MsiPath + '" /qn /norestart', '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
  end;
end;

function ProtonVpnInstalled(): Boolean;
begin
  Result := FileExists(ExpandConstant('{commonpf64}\Proton\VPN\ProtonVPN.Launcher.exe')) or
    FileExists(ExpandConstant('{commonpf64}\Proton\VPN\ProtonVPN.exe')) or
    FileExists(ExpandConstant('{commonpf32}\Proton\VPN\ProtonVPN.Launcher.exe')) or
    FileExists(ExpandConstant('{commonpf32}\Proton\VPN\ProtonVPN.exe'));
end;

procedure InstallProtonVpn();
var
  Asset, Hash, SetupPath, ErrorMessage: String;
  ResultCode: Integer;
  DownloadPage: TDownloadWizardPage;
begin
  if WizardSilent or not WizardIsTaskSelected('protonvpn') or ProtonVpnInstalled() then
    Exit;

  if IsArm64 then
  begin
    Asset := '{#ProtonArm64}';
    Hash := '{#ProtonArm64SHA}';
  end
  else
  begin
    Asset := '{#ProtonX64}';
    Hash := '{#ProtonX64SHA}';
  end;

  DownloadPage := CreateDownloadPage('Proton VPN', CustomMessage('ProtonDownload'), nil);
  DownloadPage.Add('{#ProtonRelease}' + Asset, Asset, Hash);
  DownloadPage.Show;
  ErrorMessage := '';
  try
    try
      DownloadPage.Download;
    except
      ErrorMessage := GetExceptionMessage;
    end;
  finally
    DownloadPage.Hide;
  end;

  if ErrorMessage = '' then
  begin
    SetupPath := ExpandConstant('{tmp}\') + Asset;
    if not ShellExec('runas', SetupPath, '', ExpandConstant('{tmp}'), SW_SHOWNORMAL,
      ewWaitUntilTerminated, ResultCode) then
      ErrorMessage := SysErrorMessage(ResultCode);
    if (ErrorMessage = '') and not ProtonVpnInstalled() then
      ErrorMessage := 'Proton VPN installer exit code: ' + IntToStr(ResultCode);
  end;

  if ErrorMessage <> '' then
  begin
    Log('Proton VPN setup: ' + ErrorMessage);
    SuppressibleMsgBox(CustomMessage('ProtonFallback'), mbInformation, MB_OK, IDOK);
  end;
end;
procedure CurStepChanged(CurStep: TSetupStep);
var
  PathVal, ShortcutsDir, InstallScope: String;
  RootKey: Integer;
  SubKey: String;
begin
  if CurStep = ssPostInstall then
  begin
    if IsAdminInstallMode then
      InstallScope := 'allusers'
    else
      InstallScope := 'currentuser';
    if not SaveStringToFile(ExpandConstant('{app}\spikercode-install-scope.txt'), InstallScope, False) then
      Log('SpikerCode: could not write installation scope.');
    InstallProtonVpn();
    InstallCloudflareWarp();
  end;

  if (CurStep = ssPostInstall) and WizardIsTaskSelected('addpath') then
  begin
    ShortcutsDir := ExpandConstant('{app}\shortcuts');
    if IsAdminInstallMode then
    begin
      RootKey := HKLM;
      SubKey := 'SYSTEM\CurrentControlSet\Control\Session Manager\Environment';
    end
    else
    begin
      RootKey := HKCU;
      SubKey := 'Environment';
    end;
    if RegQueryStringValue(RootKey, SubKey, 'Path', PathVal) then
    begin
      if Pos(Lowercase(ShortcutsDir), Lowercase(PathVal)) = 0 then
      begin
        if (Length(PathVal) > 0) and (PathVal[Length(PathVal)] <> ';') then
          PathVal := PathVal + ';';
        PathVal := PathVal + ShortcutsDir;
        RegWriteExpandStringValue(RootKey, SubKey, 'Path', PathVal);
      end;
    end;
  end;
end;
