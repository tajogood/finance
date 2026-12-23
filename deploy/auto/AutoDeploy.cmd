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
echo Installing automatic updates for the public site. Allow several minutes.
ssh.exe -o IdentitiesOnly=yes -o ConnectTimeout=12 -i "%KEY%" "%SERVER%" "umask 077 && mkdir -p .larix-finance/auto"
if errorlevel 1 goto fail
scp.exe -o IdentitiesOnly=yes -o ConnectTimeout=12 -i "%KEY%" build.sh install.sh sync.sh larix-sync.service larix-sync.timer larix-finance-public.service krx.json "%SERVER%:.larix-finance/auto/"
if errorlevel 1 goto fail
ssh.exe -o IdentitiesOnly=yes -o ServerAliveInterval=30 -i "%KEY%" "%SERVER%" "bash .larix-finance/auto/install.sh"
if errorlevel 1 goto fail
echo Auto deployment is active. This window can now be closed.
curl.exe -fsS --max-time 10 http://%LARIX_HOST%/version.txt
if errorlevel 1 (
 echo Server installed. Check EC2 security group inbound HTTP port 80.
) else (
 start "" "http://%LARIX_HOST%/"
)
pause
exit /b 0
:missing
echo Install Windows OpenSSH Client.
:fail
echo Connection or installation failed. Check the message above.
pause
exit /b 1
