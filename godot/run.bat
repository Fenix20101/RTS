@echo off
setlocal
cd /d "%~dp0"
if not exist "build\logs" mkdir "build\logs"
set "IMPORT_LOG=%CD%\build\logs\import-%RANDOM%-%RANDOM%.log"
set "LAUNCH_LOG=%CD%\build\logs\launch-%RANDOM%-%RANDOM%.log"
set "ENGINE=%~1"
if not defined ENGINE set "ENGINE=..\..\godot-runtime\Godot_v4.6.1-stable_win64.exe"
for %%I in ("%ENGINE%") do set "ENGINE=%%~fI"
if not exist "%ENGINE%" (
  echo Godot executable not found: "%ENGINE%"
  goto fail
)
if not exist "generated\visibility.json" (
  node export.cjs || goto fail
)
if not exist "generated\menu.json" (
  node menu_export.cjs || goto fail
)
if not exist ".godot\imported\tank-battle.svg-*.ctex" (
  echo Importing battlefield assets...
  "%ENGINE%" --headless --path "%CD%" --editor --import --quit --log-file "%IMPORT_LOG%" || goto fail
)
start "" /wait "%ENGINE%" --path "%CD%" --log-file "%LAUNCH_LOG%"
if not "%ERRORLEVEL%"=="0" goto fail
exit /b 0

:fail
echo Could not launch SteelFront. See "%LAUNCH_LOG%" or "%IMPORT_LOG%" if available.
pause
exit /b 1

