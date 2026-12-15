#!/usr/bin/env bash
# Checks the cPanel FTP account before a deploy. Never touches the site's own files.
#
#   bash scripts/test-ftp.sh           read-only: log in, and confirm it opens in the live site's folder
#   bash scripts/test-ftp.sh --write   also upload two tiny test files, open them on the site, delete them
#
# Reads CPANEL_FTP_SERVER, CPANEL_FTP_USERNAME and CPANEL_FTP_PASSWORD from the environment, and asks
# for any that are missing. On GitHub, run Actions > Test cPanel FTP to check the saved secrets.
set -uo pipefail

SITE_URL="${SITE_URL:-https://www.bigbrainfoundation.org}"
FTP_PORT="${FTP_PORT:-21}"
WRITE=false
case "${1:-}" in
  "") ;;
  --write) WRITE=true ;;
  *) echo "Usage: bash scripts/test-ftp.sh [--write]"; exit 2 ;;
esac

pass() { echo "PASS  $*"; }
fail() { echo "FAIL  $*"; exit 1; }

ask() { # variable name, prompt, "secret" to hide typing
  [ -n "${!1:-}" ] && return
  [ -t 0 ] || fail "$1 is not set"
  if [ "${3:-}" = secret ]; then read -rsp "$2: " "$1"; echo; else read -rp "$2: " "$1"; fi
  [ -n "${!1}" ] || fail "$1 is empty"
}
ask CPANEL_FTP_SERVER "FTP server"
ask CPANEL_FTP_USERNAME "FTP username"
ask CPANEL_FTP_PASSWORD "FTP password" secret

case "$CPANEL_FTP_SERVER" in
  *[/:\ ]*) fail "CPANEL_FTP_SERVER must be a hostname only, with no ftp://, port, slash or space" ;;
esac

FTP_URL="ftp://$CPANEL_FTP_SERVER:$FTP_PORT"
TMP="$(mktemp -d)"
PROBE="bbf-ftp-test-$(date +%s)-$$"
UPLOADED=()

escape() { local s="${1//\\/\\\\}"; printf '%s' "${s//\"/\\\"}"; }

# The login goes in on stdin, so it never shows in the process list.
# Encryption is required. The certificate isn't verified because the server's is self-signed;
# the deploy action behaves the same way.
ftp() {
  printf 'user = "%s:%s"\n' "$(escape "$CPANEL_FTP_USERNAME")" "$(escape "$CPANEL_FTP_PASSWORD")" |
    curl --config - --silent --show-error --ssl-reqd --insecure --connect-timeout 20 --max-time 60 "$@"
}

remove_probe() { ftp --output /dev/null --quote "DELE $1" "$FTP_URL/"; }

cleanup() {
  local f
  for f in ${UPLOADED[@]+"${UPLOADED[@]}"}; do
    remove_probe "$f" || echo "WARN  Could not delete $f. Remove it in cPanel's File Manager."
  done
  rm -rf "$TMP"
}
trap cleanup EXIT

# 1. Log in and list the folder. The listing isn't printed: GitHub logs on a public repo are public.
ftp --list-only "$FTP_URL/" > "$TMP/list"
code=$?
case $code in
  0) pass "Logged in over encrypted FTP" ;;
  6) fail "Server name not found. Check CPANEL_FTP_SERVER" ;;
  7 | 28) fail "Could not connect on port $FTP_PORT (wrong server, or a firewall is blocking it)" ;;
  64) fail "The server refused an encrypted connection" ;;
  67) fail "Login refused. Check the username (usually name@domain) and password" ;;
  *) fail "Could not log in or list the folder (curl error $code)" ;;
esac
tr -d '\r' < "$TMP/list" > "$TMP/names"

# 2. Is this the folder the website is served from?
if ! grep -qx 'index.html' "$TMP/names"; then
  if grep -qx 'public_html' "$TMP/names"; then
    fail "Login opens above the website. Set server-dir to ./public_html/ in deploy-cpanel.yml, or point the FTP account at public_html"
  fi
  fail "No index.html here, so this isn't the live site's folder. Check the FTP account's directory in cPanel"
fi
ftp --output "$TMP/ftp.html" "$FTP_URL/index.html" || fail "Could not download index.html"
curl -fsSL --max-time 30 --output "$TMP/live.html" "$SITE_URL/" || fail "Could not open $SITE_URL"
cmp -s "$TMP/ftp.html" "$TMP/live.html" ||
  fail "index.html here differs from $SITE_URL. Wrong folder, or the site is cached"
pass "Login opens in the folder that serves $SITE_URL"

if ! $WRITE; then
  echo "Read-only checks passed. Add --write to test uploading too."
  exit 0
fi

# 3. Upload test files, open them on the site, then delete them.
echo "$PROBE" > "$TMP/probe.txt"
echo "export {}; // $PROBE" > "$TMP/probe.mjs"
for ext in txt mjs; do
  UPLOADED+=("$PROBE.$ext") # before uploading, so a half-finished upload is cleaned up too
  ftp --upload-file "$TMP/probe.$ext" "$FTP_URL/$PROBE.$ext" || fail "Upload failed. The account may be read-only"
done
pass "Uploaded test files"

# Compare contents: the site answers 200 with index.html for files that don't exist.
curl -fsS --max-time 30 --output "$TMP/served.txt" "$SITE_URL/$PROBE.txt" || fail "Uploaded file didn't open on the site"
cmp -s "$TMP/probe.txt" "$TMP/served.txt" || fail "Uploaded file isn't what the site serves"
pass "Uploaded file opens on the site"

type="$(curl -fsS --max-time 30 --output "$TMP/served.mjs" --write-out '%{content_type}' "$SITE_URL/$PROBE.mjs")"
cmp -s "$TMP/probe.mjs" "$TMP/served.mjs" || fail "Uploaded .mjs file isn't what the site serves"

while [ ${#UPLOADED[@]} -gt 0 ]; do
  remove_probe "${UPLOADED[0]}" || fail "Could not delete the test file"
  UPLOADED=("${UPLOADED[@]:1}")
done
pass "Deleted test files"

case "$type" in
  *javascript*) pass ".mjs files are served as JavaScript" ;;
  *) echo "NOTE  .mjs files are served as '${type:-no type}'. That's fine: the build outputs them as .js (vite.config.ts)" ;;
esac
echo "All checks passed."
