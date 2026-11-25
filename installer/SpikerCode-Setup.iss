; SpikerCode V1 Custom Installer (Inno Setup 6)
; Suporta: Instalacao para Todos os Usuarios ou Apenas para Mim,
; Termos de Uso, Guia Rapido, Reparo/Reinstalacao, Desinstalacao limpa e Logo oficial.

#define AppName      "SpikerCode"
#define AppVersion   "1.0.0"
#define AppPublisher "SpikerCode"
#define AppURL       "https://discord.gg/m5DtUxqvQv"

[Setup]
AppId={{8F3A9C21-5D4E-4B7A-9C12-6E4F8A1B3D50}
AppName={#AppName}
AppVersion={#AppVersion}
AppVerName={#AppName} V1 ({#AppVersion})
AppPublisher={#AppPublisher}
AppPublisherURL={#AppURL}
AppSupportURL={#AppURL}
AppUpdatesURL={#AppURL}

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
UninstallDisplayName={#AppName} V1
WizardStyle=modern
WizardImageFile=wizard-sidebar.bmp
WizardSmallImageFile=wizard-small.bmp

; Saida e compressao (fast para nao estourar memoria/disco durante build)
OutputDir=dist
OutputBaseFilename=SpikerCode-V1-Setup
Compression=lzma2/fast
SolidCompression=no
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
ChangesEnvironment=yes

[Languages]
Name: "brazilianportuguese"; MessagesFile: "compiler:Languages\BrazilianPortuguese.isl"
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "Criar atalho na Área de Trabalho"; GroupDescription: "Atalhos adicionais:"; Flags: checkedonce
Name: "addpath"; Description: "Adicionar 'spikercode' (CLI) ao PATH do terminal"; GroupDescription: "Terminal:"; Flags: checkedonce

[InstallDelete]
; Limpa arquivos antigos do app ao reparar/reinstalar sem apagar dados do usuario em %APPDATA%
Type: filesandordirs; Name: "{app}\desktop-pkg\out"

[Files]
; Pacote principal do SpikerCode
Source: "..\desktop-pkg\*"; DestDir: "{app}\desktop-pkg"; Flags: ignoreversion recursesubdirs createallsubdirs
; Runtime Electron
Source: "..\electron\*"; DestDir: "{app}\electron"; Flags: ignoreversion recursesubdirs createallsubdirs
; Rotacionador ProtonVPN e Temas
Source: "..\core\*"; Excludes: "vpn-state.json"; DestDir: "{app}\core"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "..\themes\*"; DestDir: "{app}\themes"; Flags: ignoreversion recursesubdirs createallsubdirs
; Atalhos portateis da instalacao + CLI + icone
Source: "installed-shortcuts\SpikerCode-Desktop.bat"; DestDir: "{app}\shortcuts"; Flags: ignoreversion
Source: "installed-shortcuts\SpikerCode.vbs"; DestDir: "{app}\shortcuts"; Flags: ignoreversion
Source: "..\shortcuts\spikercode.cmd"; DestDir: "{app}\shortcuts"; Flags: ignoreversion
Source: "..\shortcuts\icon.ico"; DestDir: "{app}\shortcuts"; Flags: ignoreversion
; Documentacao (Termos e Guia)
Source: "TERMOS.txt"; DestDir: "{app}"; Flags: ignoreversion
Source: "GUIA.txt"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{group}\{#AppName}"; Filename: "{app}\shortcuts\SpikerCode.vbs"; IconFilename: "{app}\shortcuts\icon.ico"; WorkingDir: "{app}"
Name: "{group}\{#AppName} CLI"; Filename: "{app}\shortcuts\spikercode.cmd"; IconFilename: "{app}\shortcuts\icon.ico"; WorkingDir: "{app}"
Name: "{group}\Guia Rápido"; Filename: "{app}\GUIA.txt"
Name: "{group}\Reparar / Desinstalar {#AppName}"; Filename: "{uninstallexe}"
Name: "{autodesktop}\{#AppName}"; Filename: "{app}\shortcuts\SpikerCode.vbs"; IconFilename: "{app}\shortcuts\icon.ico"; WorkingDir: "{app}"; Tasks: desktopicon

[Run]
Filename: "{app}\shortcuts\SpikerCode.vbs"; Description: "Iniciar o {#AppName} agora"; Flags: shellexec postinstall skipifsilent

[Code]
// Modo Reparo: se ja estiver instalado, avisa e permite reparar/atualizar mantendo dados
function InitializeSetup(): Boolean;
var
  ExistingDir: String;
  Choice: Integer;
begin
  Result := True;
  if RegQueryStringValue(HKCU, 'Software\Microsoft\Windows\CurrentVersion\Uninstall\{8F3A9C21-5D4E-4B7A-9C12-6E4F8A1B3D50}_is1', 'InstallLocation', ExistingDir) or
     RegQueryStringValue(HKLM, 'Software\Microsoft\Windows\CurrentVersion\Uninstall\{8F3A9C21-5D4E-4B7A-9C12-6E4F8A1B3D50}_is1', 'InstallLocation', ExistingDir) then
  begin
    Choice := MsgBox('O SpikerCode já está instalado em:' + #13#10 + ExistingDir + #13#10#13#10 +
                     'Deseja REPARAR / ATUALIZAR a instalação atual (seus chats e configurações serão mantidos)?',
                     mbConfirmation, MB_YESNO);
    if Choice = IDNO then
      Result := False;
  end;
end;

procedure CurStepChanged(CurStep: TSetupStep);
var
  PathVal, ShortcutsDir: String;
  RootKey: Integer;
  SubKey: String;
begin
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
