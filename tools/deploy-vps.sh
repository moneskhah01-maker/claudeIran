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
UNITS="claudeiran-publish.timer claudeiran-publish.path"
mkdir -p "$IN" "$BASE/deps" "$BASE/releases" "$BASE/builds" /var/lib/claudeiran/cms
# the publisher swaps $BASE/current by renaming a temp link inside $BASE, so it owns $BASE (not recursive)
chown claudeiran:claudeiran "$BASE"
chown -R claudeiran:claudeiran "$BASE/incoming" "$BASE/deps" "$BASE/releases" "$BASE/builds" /var/lib/claudeiran
chmod 750 /var/lib/claudeiran
tar -xzf /root/claudeiran-src.tgz -C "$IN"
rm -f /root/claudeiran-src.tgz
chown -R claudeiran:claudeiran "$IN"
# no scheduled publish while code and node_modules change
for u in $UNITS; do systemctl stop "$u" 2>/dev/null || true; done
restart_units() { for u in $UNITS; do systemctl is-enabled "$u" >/dev/null 2>&1 && systemctl start "$u" || true; done; }
PREV=$(readlink "$BASE/current" || true)
# any failure after this point: put the previous release back if current moved, restart the site, resume the units
on_exit() {
  rc=$?
  if [ $rc != 0 ] && [ -n "$PREV" ] && [ "$(readlink "$BASE/current" || true)" != "$PREV" ]; then
    echo "deploy failed (exit $rc): rolling back to $PREV"
    ln -sfn "$PREV" "$BASE/current.rollback" && mv -T "$BASE/current.rollback" "$BASE/current"
    systemctl restart claudeiran || true
  fi
  restart_units
}
trap on_exit EXIT
# a publish that is already running finishes first (it would fail when node_modules is swapped)
for i in $(seq 1 180); do systemctl is-active --quiet claudeiran-publish.service || break; [ $i = 180 ] && { echo "a publish is still running after 15 minutes"; exit 1; }; sleep 5; done
# shared Linux node_modules: install into deps.new, swap only after success, lockfile copied last
if ! cmp -s "$IN/package-lock.json" "$BASE/deps/package-lock.json" || [ ! -d "$BASE/deps/node_modules" ]; then
  rm -rf "$BASE/deps.new"; mkdir -p "$BASE/deps.new"
  cp "$IN/package.json" "$IN/package-lock.json" "$BASE/deps.new/"
  chown -R claudeiran:claudeiran "$BASE/deps.new"
  runuser -u claudeiran -- bash -c "cd $BASE/deps.new && HOME=$BASE/deps npm ci --ignore-scripts --no-audit --no-fund --loglevel=error --cache $BASE/deps/.npm-cache"
  rm -rf "$BASE/deps/node_modules.old"
  [ -d "$BASE/deps/node_modules" ] && mv "$BASE/deps/node_modules" "$BASE/deps/node_modules.old"
  mv "$BASE/deps.new/node_modules" "$BASE/deps/node_modules"
  cp "$BASE/deps.new/package.json" "$BASE/deps.new/package-lock.json" "$BASE/deps/"
  rm -rf "$BASE/deps.new" "$BASE/deps/node_modules.old"
  chown -R claudeiran:claudeiran "$BASE/deps"
fi
# the publisher imports the panel's modules, so the incoming tree needs the shared node_modules too
ln -sfn "$BASE/deps/node_modules" "$IN/node_modules"
systemd-run --wait --pipe --collect --quiet -p User=claudeiran -p Group=claudeiran -p EnvironmentFile=/etc/claudeiran.env   -p WorkingDirectory=$BASE -p Nice=10 -p MemoryMax=1500M -p TimeoutStartSec=15min   /usr/local/bin/node "$IN/cms/publisher.mjs" rebuild --src "$IN"
rm -rf "$IN"
systemctl restart claudeiran
ok=0
for i in 1 2 3 4 5 6 7 8 9 10; do
  sleep 1
  # home page served, and the sign-up API answers (GET is refused with 405 without storing anything)
  if curl -fsS -o /dev/null -H 'Host: claudeiran.com' http://127.0.0.1:3600/ && [ "$(curl -s -o /dev/null -w '%{http_code}' -H 'Host: claudeiran.com' http://127.0.0.1:3600/api/waitlist)" = 405 ]; then ok=1; break; fi
done
[ $ok = 1 ] || { echo "the site does not answer after restart"; exit 1; }   # on_exit rolls back
echo "live: $(readlink -f $BASE/current)"
REMOTE

for u in https://claudeiran.com/ https://claudeiran.com/robots.txt https://claudeiran.com/sitemap.xml https://claudeiran.com/og-image.png; do
  curl -s -o /dev/null -w "$u -> %{http_code}\n" "$u"
done
