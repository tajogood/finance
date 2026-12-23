#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
sudo -n true
base=/opt/larix-sync
root=/opt/larix-finance-public
unit=larix-finance-public.service
conf=/etc/systemd/system/$unit
test -x /home/ubuntu/.larix-finance/node || { echo 'Install Larix AWS private first.'; exit 1; }
if [ -f "$conf" ] && ! grep -qx 'Description=Larix Finance Public Static' "$conf";then echo 'Service name already used';exit 1;fi
if [ -e "$root" ] && [ ! -f "$root/.larix-public" ];then echo 'Installation path already used';exit 1;fi
if ! systemctl is-active --quiet "$unit";then
 command -v ss >/dev/null
 if [ -n "$(ss -H -ltn 'sport = :80')" ];then echo 'Port 80 already in use';exit 1;fi
fi
if ! command -v git >/dev/null;then sudo apt-get update;sudo apt-get install -y git;fi
sudo install -d -m 755 "$base" "$root"
sudo touch "$root/.larix-public"
if [ ! -x "$base/node/bin/npm" ];then
 case "$(uname -m)" in x86_64) arch=x64;; aarch64) arch=arm64;; *) exit 1;; esac
 stage=$(mktemp -d)
 trap 'rm -rf "$stage"' EXIT
 (
 cd "$stage"
 url=https://nodejs.org/dist/latest-v24.x
 curl -fsSL --retry 3 "$url/SHASUMS256.txt" -o sums
 grep -E "  node-v24[.][0-9]+[.][0-9]+-linux-$arch[.]tar[.]gz$" sums > check
 file=$(awk '{print $2}' check)
 curl -fsSL --retry 3 "$url/$file" -o "$file"
 sha256sum -c check
 sudo install -d -m 755 "$base/node"
 sudo tar -xzf "$file" --no-same-owner --strip-components=1 -C "$base/node"
 )
fi
sudo systemctl stop larix-sync.timer 2>/dev/null || true
sudo install -m 755 sync.sh build.sh "$base/"
sudo install -d -m 755 "$base/data/public"
sudo install -m 644 krx.json "$base/data/"
sudo install -m 644 /home/ubuntu/.larix-finance/app/web/20{23,24,25}{CFS,OFS}.json /home/ubuntu/.larix-finance/app/web/{Apache-2.0,data-source}.txt "$base/data/public/"
sudo install -m 644 larix-sync.timer larix-sync.service larix-finance-public.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable "$unit"
sudo rm -f "$base/version"
sudo systemctl enable --now larix-sync.timer
if ! sudo systemctl start larix-sync.service;then
 sudo journalctl -u larix-sync.service -n 40 --no-pager
 exit 1
fi
curl -fsS http://127.0.0.1/version.txt
echo 'Auto deployment enabled'
