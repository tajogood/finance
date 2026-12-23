#!/bin/bash
set -eu
unit=larix-finance-public.service
test -f /opt/larix-finance-public/.larix-public
grep -q STATE_DIRECTORY /opt/larix-finance-public/current/public.mjs || { echo "Waiting for GitHub auto-deploy. Try again in a minute."; exit 1; }
sudo -n install -d "/etc/systemd/system/$unit.d"
printf '[Service]\nStateDirectory=larix-finance-data\nStateDirectoryMode=0700\n' | sudo -n tee "/etc/systemd/system/$unit.d/finance-db.conf" >/dev/null
sudo -n systemctl daemon-reload
sudo -n systemctl restart "$unit"
for i in {1..15};do
 if curl -fs --max-time 4 -H 'X-Larix: 1' http://127.0.0.1:18763/api/storage | python3 -c 'import json,sys;sys.exit(not json.load(sys.stdin)["operator"])' 2>/dev/null;then
 echo 'SQLite operator storage ready';exit 0
 fi
 sleep 1
done
sudo journalctl -u "$unit" -n 15 --no-pager
exit 1
