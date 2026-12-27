# Run from the mobile project on Windows. Build in a fresh short path for Ninja.
param(
    [string] $ApiUrl = 'https://agroassist-api-staging.onrender.com',
    [string] $Drive = 'D:'
)
$ErrorActionPreference = 'Stop'
if ($Drive -notmatch '^[A-Za-z]:$') { throw 'Use a local drive such as D:' }
if ($ApiUrl -notmatch '^https://[A-Za-z0-9.-]+(:[0-9]+)?/?$') { throw 'Supply an HTTPS API origin.' }
$source = $PSScriptRoot
$stage = Join-Path "$Drive\" ('ag' + [guid]::NewGuid().ToString('N').Substring(0, 5))
if (!(Test-Path "$source\android\gradlew.bat") -or !(Test-Path "$source\node_modules\expo")) {
    throw 'Run npm ci and npx expo prebuild --platform android from mobile first.'
}
New-Item -ItemType Directory -Path $stage | Out-Null
Write-Host "Build folder: $stage"
$old = @{}
foreach ($name in 'NODE_ENV','EXPO_PUBLIC_API_URL','EXPO_PUBLIC_DEMO','EXPO_NO_DOTENV') {
    $old[$name] = [Environment]::GetEnvironmentVariable($name)
}
Push-Location $stage
try {
    robocopy $source $stage /E /XD .git .gradle .cxx .expo dist dist-review ios "$source\android\build" "$source\android\app\build" "$source\android\.kotlin" "$source\node_modules" /XF .env* /NFL /NDL /NP /R:1 /W:1
    if ($LASTEXITCODE -ge 8) { throw 'Project copy failed.' }
    robocopy "$source\node_modules" "$stage\node_modules" /E /XD .gradle .cxx .cache /XF .env* /MT:8 /NFL /NDL /NP /R:1 /W:1
    if ($LASTEXITCODE -ge 8) { throw 'Dependency copy failed.' }
    $file = "$stage\android\app\build.gradle"
    $config = [IO.File]::ReadAllText($file)
    if (!$config.Contains('CMAKE_OBJECT_PATH_MAX')) {
        $config = $config.Replace('defaultConfig {','defaultConfig {
        externalNativeBuild { cmake { arguments "-DCMAKE_OBJECT_PATH_MAX=250" } }')
        [IO.File]::WriteAllText($file, $config)
    }
    $env:EXPO_PUBLIC_API_URL = $ApiUrl.TrimEnd('/')
    $env:EXPO_PUBLIC_DEMO = 'false'
    $env:EXPO_NO_DOTENV = '1'
    $env:NODE_ENV = 'production'
    Set-Location "$stage\android"
    .\gradlew.bat :app:assembleRelease '-PreactNativeArchitectures=arm64-v8a,armeabi-v7a,x86_64' --max-workers=4
    if ($LASTEXITCODE -ne 0) { throw 'Android build failed. Check Gradle output above.' }
    $out = New-Item -ItemType Directory -Force -Path "$source\dist"
    $apk = Join-Path $out.FullName ('AgroAssist-' + (Get-Date -Format 'yyyyMMdd-HHmmss') + '.apk')
    Copy-Item -LiteralPath '.\app\build\outputs\apk\release\app-release.apk' -Destination $apk
    Write-Host "APK: $apk"
} finally {
    Pop-Location
    foreach ($name in $old.Keys) { [Environment]::SetEnvironmentVariable($name, $old[$name]) }
    Write-Host "Temporary copy retained for inspection. After checking the APK, remove only $stage."
}
