@echo off
setlocal
cd /d "%~dp0"
set "ENGINE=%~1"
if not defined ENGINE set "ENGINE=..\..\godot-runtime\Godot_v4.6.1-stable_win64_console.exe"
if not exist "%ENGINE%" (
  echo Pass the path to the Godot console executable with Windows export templates installed.
  exit /b 1
)
if not exist "build\logs" mkdir "build\logs"
set "LOG=%CD%\build\logs\export-%RANDOM%-%RANDOM%.log"
set "DEST=%CD%\..\dist\SteelFront-Godot"
if not exist "%DEST%" mkdir "%DEST%"

node export.cjs || exit /b 1
"%ENGINE%" --headless --path "%CD%" --editor --import --quit --log-file "%LOG%.import" || exit /b 1
"%ENGINE%" --headless --path "%CD%" --export-release "Windows Desktop" "%DEST%\SteelFront.exe" --log-file "%LOG%" || exit /b 1
if not exist "%DEST%\SteelFront.exe" exit /b 1
if not exist "%DEST%\SteelFront.pck" exit /b 1
echo Done: "%DEST%"
