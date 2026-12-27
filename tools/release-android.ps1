# Sets the next version, builds, signs and verifies the release APK on YOUR PC.
# apksigner asks for the keystore password itself. It is never stored or printed.
param(
    [Parameter(Mandatory = $true)][string]$Keystore,
    [Parameter(Mandatory = $true)][string]$PreviousApk,
    [string]$KeyAlias,
    [string]$VersionName,
    [int]$PublishedVersionCode = 1,
    [switch]$AllowNoPush
)
$ErrorActionPreference = "Stop"
$root = Split-Path $PSScriptRoot
Set-Location $root
$utf8 = New-Object System.Text.UTF8Encoding($false)
function Check($label) { if ($LASTEXITCODE -ne 0) { throw "$label failed" } }

$Keystore = (Resolve-Path $Keystore).Path
$PreviousApk = (Resolve-Path $PreviousApk).Path

$sdk = $env:ANDROID_HOME
if (-not $sdk) { $sdk = Join-Path $env:LOCALAPPDATA "Android\Sdk" }
$bt = Get-ChildItem (Join-Path $sdk "build-tools") -Directory | Sort-Object { [version]($_.Name -replace '-.*') } | Select-Object -Last 1
if (-not $bt) { throw "Android build-tools not found under $sdk" }
$aapt = Join-Path $bt.FullName "aapt.exe"
$zipalign = Join-Path $bt.FullName "zipalign.exe"
$apksigner = Join-Path $bt.FullName "apksigner.bat"
if (-not $env:JAVA_HOME) { $env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr" }

if (-not (Select-String -Path ".env*" -Pattern "^REACT_APP_SUPABASE_URL=" -Quiet)) {
    throw "REACT_APP_SUPABASE_URL not found in .env files. The APK would not connect."
}
if (-not (Test-Path "android\app\google-services.json") -and -not $AllowNoPush) {
    throw "android\app\google-services.json is missing, so push notifications would break. Add it, or pass -AllowNoPush."
}

function Get-ApkInfo($apk) {
    $line = (& $aapt dump badging $apk | Select-String "^package:").Line
    if ($line -notmatch "name='([^']+)' versionCode='(\d+)' versionName='([^']*)'") { throw "Cannot read $apk" }
    [pscustomobject]@{ Package = $Matches[1]; Code = [int]$Matches[2]; Name = $Matches[3] }
}
function Get-Cert($apk) {
    $out = & $apksigner verify --print-certs $apk
    Check "Signature verification of $apk"
    ($out | Select-String "certificate SHA-256 digest" | ForEach-Object { ($_.Line -split ": ")[-1] } | Sort-Object) -join ","
}

$old = Get-ApkInfo $PreviousApk
if ($old.Package -ne "com.blink.social") { throw "Previous APK package is $($old.Package)" }

$gradlePath = Join-Path $root "android\app\build.gradle"
$gradle = [IO.File]::ReadAllText($gradlePath)
$localCode = [int][regex]::Match($gradle, 'versionCode\s+(\d+)').Groups[1].Value
$localName = [regex]::Match($gradle, 'versionName\s+"([^"]+)"').Groups[1].Value
$code = [Math]::Max([Math]::Max($localCode, $old.Code), $PublishedVersionCode) + 1
if (-not $VersionName) {
    $parts = $localName.Split(".")
    if ($parts.Count -lt 3) { $VersionName = "$localName.1" }
    else { $parts[-1] = [string]([int]$parts[-1] + 1); $VersionName = $parts -join "." }
}
if ($VersionName -notmatch '^\d+(\.\d+){1,3}$') { throw "VersionName must look like 2.2.0" }
Write-Host "Local $localName ($localCode), previous APK $($old.Name) ($($old.Code)) -> new $VersionName ($code)"

$gradle = $gradle -replace 'versionCode\s+\d+', "versionCode $code"
$gradle = $gradle -replace 'versionName\s+"[^"]+"', "versionName `"$VersionName`""
[IO.File]::WriteAllText($gradlePath, $gradle, $utf8)
$infoPath = Join-Path $root "src\config\appInfo.js"
$info = [IO.File]::ReadAllText($infoPath) -replace "APP_VERSION = '[^']*'", "APP_VERSION = '$VersionName'"
[IO.File]::WriteAllText($infoPath, $info, $utf8)

$env:CI = "false"
npm run build; Check "Web build"
npx cap sync android; Check "Capacitor sync"
Push-Location android
.\gradlew.bat clean assembleRelease; $gradleExit = $LASTEXITCODE
Pop-Location
if ($gradleExit -ne 0) { throw "Gradle build failed" }

$built = Get-ChildItem "android\app\build\outputs\apk\release\*.apk" | Sort-Object LastWriteTime | Select-Object -Last 1
$out = Join-Path $env:USERPROFILE "Downloads\B-Link-$VersionName-$code.apk"
$aligned = "$out.aligned"
& $zipalign -p -f 4 $built.FullName $aligned; Check "zipalign"
$signArgs = @("sign", "--ks", $Keystore, "--out", $out)
if ($KeyAlias) { $signArgs += @("--ks-key-alias", $KeyAlias) }
& $apksigner @signArgs $aligned; Check "Signing"
Remove-Item $aligned

$new = Get-ApkInfo $out
if ($new.Package -ne "com.blink.social" -or $new.Code -ne $code -or $new.Name -ne $VersionName) { throw "Built APK metadata is wrong" }
if ((Get-Cert $out) -ne (Get-Cert $PreviousApk)) {
    Remove-Item $out
    throw "SIGNATURE MISMATCH: this keystore is not the one that signed the previous APK. Do not publish."
}
Write-Host "`nVERIFIED" -ForegroundColor Green
Write-Host "APK:          $out"
Write-Host "Package:      $($new.Package)"
Write-Host "versionName:  $($new.Name)"
Write-Host "versionCode:  $($new.Code)"
Write-Host "SHA-256:      $((Get-FileHash $out -Algorithm SHA256).Hash.ToLower())"
