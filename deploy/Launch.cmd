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
echo 1. Install or update and connect
echo 2. Connect only
choice /C 12 /M "Select"
if errorlevel 2 goto connect
ssh.exe -o IdentitiesOnly=yes -o ConnectTimeout=12 -i "%KEY%" "%SERVER%" "umask 077 && mkdir -p .larix-finance"
if errorlevel 1 goto fail
scp.exe -o IdentitiesOnly=yes -o ConnectTimeout=12 -i "%KEY%" larix.tar.gz install.sh "%SERVER%:.larix-finance/"
if errorlevel 1 goto fail
ssh.exe -o IdentitiesOnly=yes -i "%KEY%" "%SERVER%" "bash .larix-finance/install.sh"
if errorlevel 1 goto fail
:connect
echo Keep this window open. Close it to disconnect.
echo http://127.0.0.1:18761
ssh.exe -o IdentitiesOnly=yes -o ExitOnForwardFailure=yes -o ServerAliveInterval=30 -o ConnectTimeout=12 -i "%KEY%" -L 127.0.0.1:18761:/home/ubuntu/.larix-finance/finance.sock "%SERVER%" "test -S /home/ubuntu/.larix-finance/finance.sock && echo Connected - open http://127.0.0.1:18761 && sleep infinity"
if errorlevel 1 goto fail
exit /b 0
:missing
echo Install Windows OpenSSH Client.
:fail
echo Connection or installation failed. Check the message above.
pause
exit /b 1
