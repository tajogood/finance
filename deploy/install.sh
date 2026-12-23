#!/bin/bash
set -euo pipefail
umask 077
cd /home/ubuntu
test "$(id -un)" = ubuntu
root=/home/ubuntu/.larix-finance
mkdir -p "$root"
chmod 700 "$root"
cd "$root"
stage=$(mktemp -d "$root/install.XXXXXXXX")
trap 'rm -rf "$stage"' EXIT
for tool in curl tar sha256sum sudo systemctl;do command -v "$tool" >/dev/null || { echo "Missing $tool";exit 1; };done
sudo -n true
mkdir "$stage/app"
tar -xzf /home/ubuntu/.larix-finance/larix.tar.gz -C "$stage/app"
if [ ! -x "$root/node" ];then
 case "$(uname -m)" in x86_64) arch=x64;; aarch64) arch=arm64;; *) echo "Unsupported CPU";exit 1;; esac
 cd "$stage"
 url=https://nodejs.org/dist/latest-v24.x
 curl -fsSL --retry 3 "$url/SHASUMS256.txt" -o sums
 grep -E "  node-v24[.][0-9]+[.][0-9]+-linux-$arch[.]tar[.]gz$" sums > check
 file=$(awk '{print $2}' check)
 curl -fsSL --retry 3 "$url/$file" -o "$file"
 sha256sum -c check
 tar -xzf "$file" --strip-components=2 "${file%.tar.gz}/bin/node"
 ./node --version
 mv node "$root/node"
 cd "$root"
fi
"$root/node" --check "$stage/app/server.mjs"
cat > "$stage/service" <<'UNIT'
[Unit]
Description=Larix Finance private workspace
After=network.target
[Service]
User=ubuntu
WorkingDirectory=/home/ubuntu/.larix-finance
EnvironmentFile=-/home/ubuntu/.larix-finance/settings.env
ExecStart=/home/ubuntu/.larix-finance/node app/server.mjs
UMask=0077
Restart=on-failure
RestartSec=4
NoNewPrivileges=yes
PrivateTmp=yes
[Install]
WantedBy=multi-user.target
UNIT
unit=larix-finance-private.service
if [ -f "/etc/systemd/system/$unit" ] && ! grep -q '^Description=Larix Finance private workspace$' "/etc/systemd/system/$unit";then echo 'Service name in use';exit 1;fi
sudo -n install -m 644 "$stage/service" "/etc/systemd/system/$unit"
sudo -n systemctl daemon-reload
sudo -n systemctl enable "$unit"
sudo -n systemctl stop "$unit"
old=$(mktemp -d "$root/previous.XXXXXXXX")
if [ -d app ];then mv app "$old/app";fi
mv "$stage/app" app
sudo -n systemctl start "$unit"
for i in {1..20};do
 if curl --max-time 3 -fs --unix-socket "$root/finance.sock" http://127.0.0.1:18761/api/workspace >/dev/null;then
 echo 'Larix Finance installed and database verified.'
 exit 0
 fi
 sleep 1
done
sudo -n journalctl -u "$unit" -n 12 --no-pager
sudo -n systemctl stop "$unit"
if [ -d "$old/app" ];then mv app "$stage/failed";mv "$old/app" app;sudo -n systemctl start "$unit";fi
exit 1
