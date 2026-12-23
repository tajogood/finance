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
scp.exe -o IdentitiesOnly=yes -o ConnectTimeout=12 -i "%KEY%" public.tar.gz publish.sh "%SERVER%:.larix-finance/"
if errorlevel 1 goto fail
ssh.exe -o IdentitiesOnly=yes -o ConnectTimeout=12 -i "%KEY%" "%SERVER%" "bash .larix-finance/publish.sh"
if errorlevel 1 goto fail
echo Testing public access...
curl.exe --connect-timeout 6 --max-time 12 -fsS http://%LARIX_HOST%/ | findstr /C:"Larix Finance" >nul
if errorlevel 1 (
 echo Public access not confirmed. Check EC2 inbound HTTP TCP 80 from 0.0.0.0/0.
) else (
 echo Public site ready.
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
