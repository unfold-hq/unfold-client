param(
  [Parameter(Mandatory)] [string] $Installer,
  [Parameter(Mandatory)] [string] $Picture
)
$ErrorActionPreference = 'Stop'

function Assert($Condition, $Message) {
  if (-not $Condition) { throw $Message }
  Write-Host "ok: $Message"
}

$folder = Join-Path $env:LOCALAPPDATA 'Programs\Unfold'
$app = Join-Path $folder 'Unfold.exe'
$command = Join-Path $folder 'resources\bin\orca.exe'
$shortcut = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Unfold Desktop.lnk'
$registered = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*'
$makers = 'stably|onorca|orca\.dev|posthog|lovecast'

$install = Start-Process $Installer -ArgumentList '/S' -PassThru -Wait
Assert ($install.ExitCode -eq 0) "the installer ends with 0 (was $($install.ExitCode))"
Assert (Test-Path $app) "the app is at $app"
Assert ((Get-Item $app).VersionInfo.ProductName -eq 'Unfold Desktop') 'the program calls itself Unfold Desktop'
Assert (Test-Path $shortcut) 'the desktop has a shortcut called Unfold Desktop'
Assert (Get-ItemProperty $registered | Where-Object DisplayName -Like 'Unfold Desktop*') 'Windows lists Unfold Desktop under installed apps'
$version = & $command --version
Assert ($LASTEXITCODE -eq 0) "the command answers with version $version"

Clear-DnsClientCache
node (Join-Path $PSScriptRoot 'try-app.mjs') --app $app --picture $Picture
Assert ($LASTEXITCODE -eq 0) 'the app starts and stays up'
$asked = (Get-DnsClientCache).Entry | Sort-Object -Unique
Write-Host "names looked up: $($asked -join ', ')"
Assert (-not ($asked -match $makers)) 'no name of the makers was looked up'

$uninstaller = Join-Path $folder 'Uninstall Unfold.exe'
Start-Process $uninstaller -ArgumentList '/S' -Wait
$deadline = (Get-Date).AddSeconds(90)
while ((Test-Path $app) -and (Get-Date) -lt $deadline) { Start-Sleep 2 }
Assert (-not (Test-Path $app)) 'uninstalling removes the app'
