[Setup]
AppId=SqueezeRadarCommunity
AppName=Squeeze Radar
AppVersion={#Version}
AppPublisher=Squeeze Radar Community
AppPublisherURL=https://github.com/xiangzhang3/squeeze-radar
DefaultDirName={localappdata}\Programs\Squeeze Radar
DefaultGroupName=Squeeze Radar
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0
DisableProgramGroupPage=yes
UninstallDisplayIcon={app}\SqueezeRadar.exe
SetupIconFile=Radar.ico
OutputDir=..\dist
OutputBaseFilename=Squeeze-Radar-{#Version}-Windows-x64-Setup
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
AppMutex=Local\SqueezeRadar.Community
[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"
[Tasks]
Name: "desktopicon"; Description: "Create a desktop shortcut"; Flags: unchecked
Name: "startup"; Description: "Start monitoring in the background when I sign in"; Flags: unchecked
[Files]
Source: "..\build\desktop\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs
[Icons]
Name: "{group}\Squeeze Radar"; Filename: "{app}\SqueezeRadar.exe"
Name: "{userdesktop}\Squeeze Radar"; Filename: "{app}\SqueezeRadar.exe"; Tasks: desktopicon
Name: "{userstartup}\Squeeze Radar"; Filename: "{app}\SqueezeRadar.exe"; Parameters: "--background"; Tasks: startup
[Run]
Filename: "{app}\SqueezeRadar.exe"; Description: "Open Squeeze Radar"; Flags: postinstall nowait skipifsilent
Filename: "{app}\SqueezeRadar.exe"; Parameters: "--updated"; Flags: nowait; Check: AutoForeground
Filename: "{app}\SqueezeRadar.exe"; Parameters: "--updated --background"; Flags: nowait; Check: AutoBackground

[Code]
function AutoBackground: Boolean;
begin
  Result := (ExpandConstant('{param:RADARUPDATE|0}') = '1') and (ExpandConstant('{param:BACKGROUND|0}') = '1');
end;
function AutoForeground: Boolean;
begin
  Result := (ExpandConstant('{param:RADARUPDATE|0}') = '1') and not AutoBackground;
end;
