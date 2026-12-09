#!/usr/bin/env bash
# Deploy claudeiran.com to the Iran VPS. Run from Git Bash in the project folder:  bash tools/deploy-vps.sh
#
# Since the content panel (2026-12) the server builds every release itself, so posts the panel published
# are never lost by a deploy:
#   1. here: strict build as a quick check, then `git archive HEAD` (only committed code ships)
#   2. server: unpack into /opt/claudeiran/incoming/<ts>, refresh the shared node_modules if package-lock changed,
#      then `cms/publisher.mjs rebuild` builds source + every CMS-published post into a new release,
#      verifies it, swaps /opt/claudeiran/current atomically and health-checks (rolls back by itself)
#   3. server: restart the web service (code may have changed) and check the home page again
# Releases: /opt/claudeiran/releases/<ts> (the last few are kept). Sign-ups and CMS data: /var/lib/claudeiran.
set -euo pipefail
cd "$(dirname "$0")/.."
SSH_CFG=${SSH_CFG:-/e/VeeJay/Vps-Iran/config}   # override: SSH_CFG=/path/to/config bash tools/deploy-vps.sh
[ -f "$SSH_CFG" ] || { echo "SSH config not found: $SSH_CFG (connect the drive or set SSH_CFG)"; exit 3; }
if [ -n "$(git status --porcelain -- . ':!docs' 2>/dev/null)" ]; then echo "uncommitted changes outside docs/: commit them first (only HEAD is deployed)"; git status --short | head; exit 1; fi

BLOG_STRICT=1 npm run build >/dev/null
TS=$(date +%Y%m%d-%H%M%S)
TMP=$(mktemp -d)
git archive --format=tar.gz -o "$TMP/src.tgz" HEAD
scp -F "$SSH_CFG" "$TMP/src.tgz" vps-iran:/root/claudeiran-src.tgz
rm -rf "$TMP"

ssh -F "$SSH_CFG" vps-iran "TS=$TS bash -s" <<'REMOTE'
set -euo pipefail
BASE=/opt/claudeiran
IN=$BASE/incoming/$TS
mkdir -p "$IN" "$BASE/deps" "$BASE/releases" "$BASE/builds" /var/lib/claudeiran/cms
tar -xzf /root/claudeiran-src.tgz -C "$IN"
rm -f /root/claudeiran-src.tgz
chown -R claudeiran:claudeiran "$BASE/incoming" "$BASE/deps" "$BASE/releases" "$BASE/builds" /var/lib/claudeiran
# shared Linux node_modules, rebuilt only when the lockfile changes
if ! cmp -s "$IN/package-lock.json" "$BASE/deps/package-lock.json"; then
  cp "$IN/package.json" "$IN/package-lock.json" "$BASE/deps/"
  chown claudeiran:claudeiran "$BASE/deps/package.json" "$BASE/deps/package-lock.json"
  runuser -u claudeiran -- bash -c "cd $BASE/deps && HOME=$BASE/deps npm ci --ignore-scripts --no-audit --no-fund --loglevel=error --cache $BASE/deps/.npm-cache"
fi
systemd-run --wait --pipe --collect --quiet -p User=claudeiran -p Group=claudeiran -p EnvironmentFile=/etc/claudeiran.env \
  -p WorkingDirectory=$BASE -p Nice=10 -p MemoryMax=1500M -p TimeoutStartSec=15min \
  /usr/local/bin/node "$IN/cms/publisher.mjs" rebuild --src "$IN"
rm -rf "$IN"
systemctl restart claudeiran
sleep 2
curl -fsS -o /dev/null -H 'Host: claudeiran.com' http://127.0.0.1:3600/ || { echo "home page does not answer after restart"; exit 1; }
echo "live: $(readlink -f $BASE/current)"
REMOTE

for u in https://claudeiran.com/ https://claudeiran.com/robots.txt https://claudeiran.com/sitemap.xml https://claudeiran.com/og-image.png; do
  curl -s -o /dev/null -w "$u -> %{http_code}\n" "$u"
done
