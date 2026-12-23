#!/bin/bash
set -euo pipefail
export HOME=$PWD
export PATH=/opt/larix-sync/node/bin:$PATH
export GIT_TERMINAL_PROMPT=0
export npm_config_cache="$PWD/npm-cache"
repo=https://github.com/tajogood/finance.git
head_sha() { git ls-remote --exit-code "$repo" refs/heads/main | cut -f1; }
sha=$(head_sha)
[[ $sha =~ ^[a-f0-9]{40}$ ]]
[ "$sha" != "${1:-}" ] || exit 0
rm -rf source
git clone -q --depth 1 --single-branch --branch main "$repo" source
cd source
test "$(git rev-parse HEAD)" = "$sha"
cp /opt/larix-sync/data/krx.json app/
cp /opt/larix-sync/data/public/* public/
npm ci --ignore-scripts --no-audit --no-fund --prefer-offline
npm test
npm run build
npm run test:guest
test -s guest/web/index.html
node --check guest/public.mjs
node --input-type=module -e "import fs from 'node:fs'; if(JSON.parse(fs.readFileSync('guest/web/companies.json')).length<1000)process.exit(1)"
test "$sha" = "$(head_sha)"
echo "$sha" > ../ready
