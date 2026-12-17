@echo off
setlocal
cd /d "%~dp0"
if not exist ".cache" mkdir ".cache"
set "TEMP=%CD%\.cache"
set "TMP=%TEMP%"
set "LOCALAPPDATA=%TEMP%"
set "APPDATA=%TEMP%"
set "PATH=%CD%\.cache\tools\node_modules\node-win-x64\bin;%CD%\.cache\tools\node_modules\.bin;%PATH%"
if not exist ".cache\tools\node_modules\@embedded-postgres\windows-x64\native\bin\postgres.exe" (
 call npm.cmd install --prefix .cache\tools --cache .cache\npm --no-audit --no-fund pnpm@11.25.0 node-win-x64@24.24.0 @embedded-postgres/windows-x64@19.0.0-beta.20
 if errorlevel 1 exit /b 1
)
if not exist "node_modules\vite\bin\vite.js" (
 node .cache\tools\node_modules\pnpm\bin\pnpm.cjs install --frozen-lockfile
 if errorlevel 1 exit /b 1
)
node scripts\start.mjs
