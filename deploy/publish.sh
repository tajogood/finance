#!/bin/bash
set -euo pipefail
cd /home/ubuntu/.larix-finance
test -x ./node || { echo 'Install private Larix first.';exit 1; }
sudo -n true
root=/opt/larix-finance-public
unit=larix-finance-public.service
conf=/etc/systemd/system/$unit
if [ -e "$conf" ] && ! grep -qx 'Description=Larix Finance Public Static' "$conf";then echo "Service name already used";exit 1;fi
if [ -e "$root" ] && [ ! -f "$root/.larix-public" ];then echo 'Installation path in use';exit 1;fi
if ! systemctl is-active --quiet "$unit";then
 ./node -e 'require("net").createServer().on("error",()=>{console.error("Cannot bind port 80. Check existing services.");process.exit(1)}).listen(80,"0.0.0.0",function(){this.close()})' 2>/dev/null || {
  command -v ss >/dev/null || exit 1
  if [ -n "$(ss -H -ltn 'sport = :80')" ];then echo 'Port 80 already in use. Existing service unchanged.';exit 1;fi
 }
fi
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
tar -xzf public.tar.gz -C "$stage"
test -s "$stage/web/index.html"
./node --check "$stage/public.mjs"
cat > "$stage/unit" <<'UNIT'
[Unit]
Description=Larix Finance Public Static
After=network.target
[Service]
DynamicUser=yes
WorkingDirectory=/opt/larix-finance-public/current
ExecStart=/opt/larix-finance-public/current/node public.mjs
AmbientCapabilities=CAP_NET_BIND_SERVICE
CapabilityBoundingSet=CAP_NET_BIND_SERVICE
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
PrivateDevices=true
Restart=on-failure
RestartSec=4
[Install]
WantedBy=multi-user.target
UNIT
sudo install -d -m 755 "$root"
sudo touch "$root/.larix-public"
new=$(sudo mktemp -d "$root/release.XXXXXXXX")
sudo install -m 755 node "$new/node"
sudo install -m 644 "$stage/public.mjs" "$new/public.mjs"
sudo cp -r "$stage/web" "$new/web"
sudo chmod -R a+rX "$new"
previous=$(readlink "$root/current" || true)
sudo ln -sfnT "$new" "$root/current"
sudo install -m 644 "$stage/unit" "$conf"
sudo systemctl daemon-reload
sudo systemctl enable "$unit"
sudo systemctl restart "$unit"
for i in {1..15};do
 if curl --max-time 3 -fs http://127.0.0.1/ | cmp -s - "$stage/web/index.html" && systemctl is-active --quiet "$unit" && [ "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1/api/workspace)" = 404 ];then
  echo "Port 80 OK. Allow HTTP 80 from 0.0.0.0/0 in EC2 Security Group."
  exit 0
 fi
 sleep 1
done
sudo journalctl -u "$unit" -n 12 --no-pager
sudo systemctl stop "$unit"
if [ -n "$previous" ];then sudo ln -sfnT "$previous" "$root/current";sudo systemctl start "$unit";else sudo systemctl disable "$unit";fi
exit 1
