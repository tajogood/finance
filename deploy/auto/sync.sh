#!/bin/bash
set -euo pipefail
base=/opt/larix-sync
root=/opt/larix-finance-public
work=/var/lib/larix-build
unit=larix-finance-public.service
current=$(cat "$base/version" 2>/dev/null || true)
rm -f "$work/ready"
systemd-run --quiet --wait --pipe --collect --unit=larix-build \
 -p DynamicUser=yes -p StateDirectory=larix-build -p WorkingDirectory="$work" \
 -p ProtectHome=yes -p PrivateTmp=yes -p NoNewPrivileges=yes -p ProtectSystem=strict \
 -p MemoryMax=1200M -p TasksMax=160 -p RuntimeMaxSec=900 -p KillMode=control-group \
 -p 'IPAddressDeny=169.254.0.0/16' -p 'IPAddressDeny=fd00:ec2::254/128' \
 /bin/bash "$base/build.sh" "$current"
[ -f "$work/ready" ] || exit 0
sha=$(cat "$work/ready")
[[ $sha =~ ^[a-f0-9]{40}$ ]]
previous=$(readlink "$root/current" || true)
new=$(mktemp -d "$root/release.XXXXXXXX")
chmod 755 "$new"
trap 'if [ "$(readlink "$root/current" || true)" != "$new" ];then rm -rf "$new";fi' EXIT
python3 - "$work" "$new" <<'PY'
import os,sys,shutil,pathlib
work,new=map(pathlib.Path,sys.argv[1:])
app=work/'source'/'guest'
for p in [work/'source',app,app/'web']:
    if p.is_symlink() or not p.is_dir():raise RuntimeError('Invalid build directory')
def copy(src,dst):
    if src.is_symlink() or not src.is_file():raise RuntimeError('Invalid build file')
    shutil.copyfile(src,dst)
    dst.chmod(0o644)
copy(app/'public.mjs',new/'public.mjs')
for p in (app/'web').rglob('*'):
    if p.is_symlink():raise RuntimeError('Unexpected link')
    if p.is_file():
        dst=new/p.relative_to(app)
        dst.parent.mkdir(exist_ok=True,parents=True)
        copy(p,dst)
PY
ln -s "$base/node/bin/node" "$new/node"
echo "$sha" > "$new/web/version.txt"
switch() {
 ln -sfnT "$1" "$root/next"
 mv -Tf "$root/next" "$root/current"
 systemctl restart "$unit"
}
if switch "$new";then
 for i in {1..15};do
  if systemctl is-active --quiet "$unit" &&
     [ "$(curl -fs --max-time 3 http://127.0.0.1/version.txt || true)" = "$sha" ] &&
     curl -fs --max-time 3 http://127.0.0.1/ | cmp -s - "$new/web/index.html" &&
     [ "$(curl -s --max-time 3 -o /dev/null -w '%{http_code}' http://127.0.0.1/api/workspace)" = 404 ];then
    printf '%s\n' "$sha" > "$base/version.tmp"
    mv "$base/version.tmp" "$base/version"
    echo "Deployed $sha"
    for release in "$root"/release.????????;do
     if [ "$release" != "$new" ] && [ "$release" != "$previous" ] && [ -f "$release/web/version.txt" ];then rm -rf "$release";fi
    done
    exit 0
  fi
  sleep 1
 done
fi
echo 'Health check failed. Restoring previous release.' >&2
if [ -n "$previous" ];then switch "$previous";else systemctl stop "$unit";rm -f "$root/current";fi
exit 1
