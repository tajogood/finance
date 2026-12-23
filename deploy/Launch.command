#!/bin/bash
set -eu
cd "$(dirname "$0")"
key=$(osascript -e 'POSIX path of (choose file with prompt "Select EC2 PEM private key")')
if [ -z "${LARIX_HOST:-}" ];then read -rp "EC2 IPv4: " LARIX_HOST;fi
server="ubuntu@$LARIX_HOST"
opts=(-o IdentitiesOnly=yes -o ConnectTimeout=12 -i "$key")
read -rp "1 Install/update and connect, 2 Connect only: " action
case "$action" in
1) ssh "${opts[@]}" "$server" "umask 077 && mkdir -p .larix-finance"; scp "${opts[@]}" larix.tar.gz install.sh "$server:.larix-finance/";ssh "${opts[@]}" "$server" "bash .larix-finance/install.sh";;
2) ;;
*) exit 1;;
esac
echo 'Keep this window open.'
ssh "${opts[@]}" -o ExitOnForwardFailure=yes -o ServerAliveInterval=30 -L 127.0.0.1:18761:/home/ubuntu/.larix-finance/finance.sock "$server" "test -S /home/ubuntu/.larix-finance/finance.sock && echo Connected - open http://127.0.0.1:18761 && sleep infinity"
