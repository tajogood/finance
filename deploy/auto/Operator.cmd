@echo off
setlocal DisableDelayedExpansion
cd /d "%~dp0"
where ssh.exe >nul || goto missing
where scp.exe >nul || goto missing
set "KEY="
for /f "usebackq delims=" %%K in (`powershell.exe -NoProfile -STA -Command "Add-Type -AssemblyName System.Windows.Forms; $f=New-Object System.Windows.Forms.OpenFileDialog; $f.Title='Select EC2 PEM private key'; $f.Filter='EC2 key (*.pem)|*.pem|All files|*.*'; if($f.ShowDialog() -eq 'OK'){$f.FileName}"`) do set "KEY=%%K"
if not defined KEY exit /b 1
if not defined LARIX_HOST set /p "LARIX_HOST=EC2 IPv4: "
if not defined LARIX_HOST exit /b 1
set "SERVER=ubuntu@%LARIX_HOST%"
choice /C 12 /M "1 Install database and connect, 2 Connect only"
if errorlevel 2 goto connect
scp.exe -o IdentitiesOnly=yes -i "%KEY%" enable-db.sh "%SERVER%:.larix-finance/"
if errorlevel 1 goto fail
ssh.exe -o IdentitiesOnly=yes -i "%KEY%" "%SERVER%" "bash .larix-finance/enable-db.sh"
if errorlevel 1 goto fail
:connect
echo Keep this window open. Open http://127.0.0.1:18763/
ssh.exe -o IdentitiesOnly=yes -o ExitOnForwardFailure=yes -o ServerAliveInterval=30 -i "%KEY%" -L 127.0.0.1:18763:127.0.0.1:18763 "%SERVER%" "curl -fs -H 'X-Larix: 1' http://127.0.0.1:18763/api/storage -o /dev/null && echo Connected && sleep infinity"
:fail
pause
exit /b 1
:missing
echo Install Windows OpenSSH Client
pause
