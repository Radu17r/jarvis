; Installerul Jarvis. Se instalează doar pentru utilizatorul curent, fără drepturi de administrator.
[Setup]
AppId={{6B0F3C52-9B0E-4B7C-8C0B-1B6E6E3F7A41}
AppName=Jarvis
AppVersion={#Versiune}
AppVerName=Jarvis {#Versiune}
VersionInfoVersion={#Versiune}
DefaultDirName={localappdata}\Programs\Jarvis
PrivilegesRequired=lowest
DisableProgramGroupPage=yes
DisableDirPage=yes
DisableReadyPage=yes
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0.17763
OutputDir={#Iesire}
OutputBaseFilename=Jarvis-Setup
SetupIconFile=jarvis.ico
UninstallDisplayIcon={app}\Jarvis.exe
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
CloseApplications=no

[Messages]
SetupAppTitle=Instalare
SetupWindowTitle=Instalare %1
UninstallAppTitle=Dezinstalare
UninstallAppFullTitle=Dezinstalare %1
ButtonBack=Îna&poi
ButtonNext=&Continuă
ButtonInstall=&Instalează
ButtonCancel=Renunță
ButtonFinish=&Gata
ButtonYes=&Da
ButtonNo=&Nu
ExitSetupTitle=Oprești instalarea?
ExitSetupMessage=Instalarea nu s-a terminat. Dacă o oprești acum, Jarvis nu va fi instalat.%n%nO oprești?
WizardSelectTasks=Înainte de instalare
SelectTasksDesc=Alege ce vrei să pregătesc.
SelectTasksLabel2=Le poți schimba și mai târziu.
WizardPreparing=Pregătire
PreparingDesc=Pregătesc instalarea.
WizardInstalling=Se instalează
InstallingLabel=Durează sub un minut.
StatusExtractFiles=Copiez fișierele...
StatusCreateIcons=Creez scurtăturile...
StatusCreateRegistryEntries=Salvez setările...
StatusSavingUninstall=Pregătesc dezinstalarea...
StatusRunProgram=Termin instalarea...
FinishedHeadingLabel=Jarvis e instalat
FinishedLabel=La prima deschidere, Jarvis te ajută să-l configurezi în câțiva pași.
FinishedLabelNoIcons=La prima deschidere, Jarvis te ajută să-l configurezi în câțiva pași.
ClickFinish=Apasă Gata ca să închizi fereastra.
ConfirmUninstall=Dezinstalezi Jarvis?
WizardUninstalling=Se dezinstalează
StatusUninstalling=Dezinstalez %1...
UninstallStatusLabel=Durează câteva secunde.
UninstalledAll=Jarvis a fost dezinstalat.
UninstalledMost=Jarvis a fost dezinstalat. Câteva fișiere erau folosite și au rămas în folderul aplicației.

[Tasks]
Name: pornire; Description: "Pornește Jarvis odată cu Windows (altfel telefonul nu îl găsește)"
Name: birou; Description: "Pune o scurtătură pe ecran"

[Files]
Source: "{#Pachet}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{userprograms}\Jarvis"; Filename: "{app}\Jarvis.exe"
Name: "{userdesktop}\Jarvis"; Filename: "{app}\Jarvis.exe"; Tasks: birou

[Registry]
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Run"; ValueType: string; ValueName: "Jarvis"; ValueData: """{app}\Jarvis.exe"" --ascuns"; Tasks: pornire

[Run]
Filename: "{app}\Jarvis.exe"; Description: "Deschide Jarvis"; Flags: nowait postinstall skipifsilent

[UninstallRun]
Filename: "{app}\Jarvis.exe"; Parameters: "--opreste"; RunOnceId: "Opreste"; Flags: waituntilterminated

[Code]
// La actualizare, Jarvis cel vechi se oprește singur și frumos, ca fișierele să poată fi înlocuite.
function PrepareToInstall(var NeedsRestart: Boolean): String;
var Cod: Integer;
begin
  if FileExists(ExpandConstant('{app}\Jarvis.exe')) then Exec(ExpandConstant('{app}\Jarvis.exe'), '--opreste', '', SW_HIDE, ewWaitUntilTerminated, Cod);
  Result := '';
end;

// Dosarul de date pe care îl folosește aplicația: JARVIS_DATE, dacă e pus (ca în Jarvis.cs și config.mjs), altfel %USERPROFILE%\.jarvis.
// Un JARVIS_DATE ciudat (rădăcina unui disc, un dosar fără config.json de-al lui Jarvis) nu se șterge: se ia dosarul obișnuit.
function DosarDate(Variabila: String): String;
var D: String;
begin
  Result := GetEnv('USERPROFILE') + '\.jarvis';
  D := RemoveBackslashUnlessRoot(Trim(GetEnv(Variabila)));
  if (D <> '') and (Length(D) > 3) and FileExists(AddBackslash(D) + 'config.json') then Result := D;
end;

procedure CurUninstallStepChanged(Pas: TUninstallStep);
begin
  if Pas <> usPostUninstall then Exit;
  RegDeleteValue(HKEY_CURRENT_USER, 'Software\Microsoft\Windows\CurrentVersion\Run', 'Jarvis');
  if not UninstallSilent then
    if MsgBox('Ștergi și setările, memoria, istoricul și cheile lui Jarvis?' + #13#10 + 'Documentele din folderul de lucru rămân oricum.', mbConfirmation, MB_YESNO or MB_DEFBUTTON2) = IDYES then
      DelTree(DosarDate('JARVIS_DATE'), True, True, True);
end;
