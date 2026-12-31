param([Parameter(Mandatory=$true)][ValidatePattern('^https://[a-zA-Z0-9.-]+/SIR-API/v1$')][string]$Endpoint)
$ErrorActionPreference="Stop"
$folder=Join-Path $env:LOCALAPPDATA "SIR-Distribution"
New-Item -ItemType Directory -Force $folder | Out-Null
$env:SIR_KEYSTORE=Join-Path $folder "android-release.p12"
$vault=Join-Path $folder "android-release.dpapi"
if(!(Test-Path $vault)){
 if(Test-Path $env:SIR_KEYSTORE){throw 'Missing signing secret'}
 $buffer=New-Object byte[] 32
 $rng=[Security.Cryptography.RandomNumberGenerator]::Create()
 $rng.GetBytes($buffer)
 $rng.Dispose()
 ConvertTo-SecureString ([Convert]::ToBase64String($buffer)) -AsPlainText -Force | ConvertFrom-SecureString | Set-Content $vault
}
$env:SIR_SIGN_PASSWORD=[Net.NetworkCredential]::new('',((Get-Content $vault) | ConvertTo-SecureString)).Password
if(!(Test-Path $env:SIR_KEYSTORE)){
 & 'C:/Program Files/Android/Android Studio/jbr/bin/keytool.exe' -genkeypair -alias sir -keyalg RSA -keysize 3072 -validity 10000 -keystore $env:SIR_KEYSTORE -storetype PKCS12 -storepass:env SIR_SIGN_PASSWORD -dname "CN=SIR Distribution"
 if($LASTEXITCODE){throw 'Signature'}
}

Push-Location "$PSScriptRoot/../../mobile"
try {
 flutter.bat pub get --offline
 if($LASTEXITCODE){throw 'Flutter dependencies'}
 $registrant='android/app/src/main/java/io/flutter/plugins/GeneratedPluginRegistrant.java'
 if(!(Test-Path $registrant) -or !(Select-String -Path $registrant -Pattern 'SqflitePlugin' -Quiet)){throw 'SQLite plugin missing'}
 flutter.bat build apk --release --no-pub "--dart-define=SIR_API=$Endpoint"
 if($LASTEXITCODE){throw 'Compilation APK'}
 Copy-Item build/app/outputs/flutter-apk/app-release.apk ../artifacts/SIR-Distribution-LWS.apk -Force
}finally{Pop-Location;Remove-Item Env:SIR_SIGN_PASSWORD}
