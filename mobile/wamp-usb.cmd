@echo off
cd /d "%~dp0"
set "ADB=%LOCALAPPDATA%\Android\Sdk\platform-tools\adb.exe"
if not exist "%ADB%" set "ADB=adb"
"%ADB%" reverse tcp:18080 tcp:80 || exit /b 1
for /f %%D in ('%ADB% get-serialno') do set "DEVICE=%%D"
if not defined DEVICE exit /b 1
call flutter run -d "%DEVICE%" --debug --dart-define=SIR_WAMP=true
"%ADB%" reverse --remove tcp:18080
