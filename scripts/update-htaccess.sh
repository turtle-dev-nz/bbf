#!/usr/bin/env bash
# Adds a "don't cache the pages" header to the live site's .htaccess, over the deploy's FTP account.
#
#   bash scripts/update-htaccess.sh            check only: is the block there, does the site answer
#   bash scripts/update-htaccess.sh --inspect  also save .htaccess and the folder listing, encrypted to
#                                              INSPECT_PUBKEY (base64 of an RSA public key PEM), as inspect.enc
#   bash scripts/update-htaccess.sh --apply    add the block, check the site, and put the old file back if it broke
#
# Why: the host's NGINX cache keeps serving old pages after a deploy. With this header the pages
# (index.html) are never cached, so a deploy shows up at once. Images, JS and CSS are untouched.
# The deploy itself never uploads .htaccess (deploy-cpanel.yml); this is the only thing that changes it.
#
# The block sits between two marker comments, so a second run sees it and does nothing.
# To undo: delete the marked lines in cPanel's File Manager, or restore the .htaccess.bak-* copy this
# leaves beside it (Apache never serves files starting with .ht).
#
# Reads CPANEL_FTP_SERVER, CPANEL_FTP_USERNAME and CPANEL_FTP_PASSWORD. On GitHub: Actions > Update .htaccess.
# Never prints the file itself: GitHub logs on a public repo are public.
set -uo pipefail

SITE_URL="${SITE_URL:-https://www.bigbrainfoundation.org}"
FTP_PORT="${FTP_PORT:-21}"
APPLY=false
INSPECT=false
case "${1:-}" in
  "") ;;
  --apply) APPLY=true ;;
  --inspect) INSPECT=true ;;
  *) echo "Usage: bash scripts/update-htaccess.sh [--inspect | --apply]"; exit 2 ;;
esac

pass() { echo "PASS  $*"; }
fail() { echo "FAIL  $*"; exit 1; }

for v in CPANEL_FTP_SERVER CPANEL_FTP_USERNAME CPANEL_FTP_PASSWORD; do
  [ -n "${!v:-}" ] || fail "$v is not set"
done
case "$CPANEL_FTP_SERVER" in
  *[/:\ ]*) fail "CPANEL_FTP_SERVER must be a hostname only" ;;
esac

FTP_URL="ftp://$CPANEL_FTP_SERVER:$FTP_PORT"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

escape() { local s="${1//\\/\\\\}"; printf '%s' "${s//\"/\\\"}"; }
# Same as scripts/test-ftp.sh: login on stdin, encryption required, self-signed certificate.
ftp() {
  printf 'user = "%s:%s"\n' "$(escape "$CPANEL_FTP_USERNAME")" "$(escape "$CPANEL_FTP_PASSWORD")" |
    curl --config - --silent --show-error --ssl-reqd --insecure --connect-timeout 20 --max-time 60 "$@"
}

BEGIN_MARK="# BEGIN bbf: don't cache pages"
END_MARK="# END bbf: don't cache pages"
BLOCK="$BEGIN_MARK
# Added by scripts/update-htaccess.sh so the host's cache never keeps old pages after a deploy.
<IfModule mod_headers.c>
  <FilesMatch \"\\.html\$\">
    Header set Cache-Control \"no-cache\"
  </FilesMatch>
</IfModule>
$END_MARK"

# Pages that must still work afterwards. The query skips the host's cache, so this sees the server itself.
PAGES=(/ /sams-big-brain-run /sams-big-brain-run/the-run /sams-big-brain-run/faq)
site_ok() {
  local p code bad=0 nc="nc=$(date +%s)$RANDOM"
  for p in "${PAGES[@]}"; do
    code="$(curl -s -o "$TMP/page" -w '%{http_code}' --max-time 30 "$SITE_URL$p?$nc")"
    if [ "$code" = 200 ] && grep -q 'id="root"' "$TMP/page"; then
      echo "      $p: $code"
    else
      echo "      $p: $code, not the site's page"
      bad=1
    fi
  done
  return $bad
}

# 1. The live file.
ftp --output "$TMP/orig" "$FTP_URL/.htaccess" || fail "Could not download .htaccess"
[ -s "$TMP/orig" ] || fail ".htaccess is empty or missing. Stopping, since the site's routing depends on it"
pass "Downloaded .htaccess ($(wc -l < "$TMP/orig") lines)"
grep -q 'RewriteRule' "$TMP/orig" || fail ".htaccess has no RewriteRule, so it isn't what was expected. Stopping"

# Read-only look, for a person to check before --apply. Encrypted, because the log and artifacts are public.
if $INSPECT; then
  [ -n "${INSPECT_PUBKEY:-}" ] || fail "INSPECT_PUBKEY is not set"
  mkdir -p "$TMP/out"
  cp "$TMP/orig" "$TMP/out/htaccess"
  ftp -X "LIST -a" "$FTP_URL/" > "$TMP/out/listing.txt" || fail "Could not list the folder"
  tr -d '\r' < "$TMP/out/listing.txt" | awk '$1 ~ /^d/ { $1=$2=$3=$4=$5=$6=$7=$8=""; sub(/^ +/, ""); print }' |
    grep -vx '\.\|\.\.\|assets' | while IFS= read -r d; do
      echo "== $d" >> "$TMP/out/subfolders.txt"
      ftp -X "LIST -a" "$FTP_URL/$d/" >> "$TMP/out/subfolders.txt" 2>&1 || echo "(could not list)" >> "$TMP/out/subfolders.txt"
    done
  curl -sI --max-time 30 "$SITE_URL/sams-big-brain-run?nc=$(date +%s)" > "$TMP/out/headers.txt"
  tar -czf "$TMP/out.tgz" -C "$TMP/out" .
  printf '%s' "$INSPECT_PUBKEY" | base64 -d > "$TMP/pub.pem"
  openssl rand -hex -out "$TMP/key" 32
  openssl pkeyutl -encrypt -pubin -inkey "$TMP/pub.pem" -pkeyopt rsa_padding_mode:oaep -in "$TMP/key" -out inspect.key.enc ||
    fail "Could not encrypt with INSPECT_PUBKEY"
  openssl enc -aes-256-cbc -pbkdf2 -salt -pass file:"$TMP/key" -in "$TMP/out.tgz" -out inspect.enc
  pass "Saved .htaccess, the folder listing and the page headers, encrypted (inspect.enc, inspect.key.enc)"
fi

if grep -qF "$BEGIN_MARK" "$TMP/orig"; then
  pass "The no-cache block is already there. Nothing to do"
  exit 0
fi

echo "Site now:"
site_ok || fail "The site isn't answering normally even before any change. Stopping"

# Keep the file's own line endings.
if grep -q $'\r' "$TMP/orig"; then NL=$'\r\n'; else NL=$'\n'; fi
{
  cat "$TMP/orig"
  [ -n "$(tail -c1 "$TMP/orig")" ] && printf '%s' "$NL"
  printf '%s' "$NL"
  printf '%s\n' "$BLOCK" | sed "s/\$/${NL%$'\n'}/"
} > "$TMP/new"

echo "Would add:"
printf '%s\n' "$BLOCK" | sed 's/^/      /'

if ! $APPLY; then
  echo "Check only. Run with --apply (or tick 'apply' in the workflow) to make the change."
  exit 0
fi

# 2. Backup beside it, and check Apache doesn't serve it.
BACKUP=".htaccess.bak-$(date -u +%Y%m%d-%H%M%S)"
ftp --upload-file "$TMP/orig" "$FTP_URL/$BACKUP" || fail "Could not save a backup. Nothing changed"
curl -s --max-time 30 -o "$TMP/served-bak" "$SITE_URL/$BACKUP"
if cmp -s "$TMP/orig" "$TMP/served-bak"; then
  ftp --output /dev/null --quote "DELE $BACKUP" "$FTP_URL/" >/dev/null
  fail "The site would serve the backup publicly, so it was deleted again. Nothing changed"
fi
pass "Saved $BACKUP beside it (not served by the site)"

# 3. Change it, check, and put the old one back if anything broke.
restore() {
  echo "Putting the old .htaccess back…"
  ftp --upload-file "$TMP/orig" "$FTP_URL/.htaccess" &&
    ftp --output "$TMP/check" "$FTP_URL/.htaccess" && cmp -s "$TMP/orig" "$TMP/check" &&
    site_ok && fail "$1. The old .htaccess is back and the site works"
  fail "$1, AND RESTORING FAILED. In cPanel's File Manager, copy $BACKUP over .htaccess"
}

ftp --upload-file "$TMP/new" "$FTP_URL/.htaccess" || restore "Upload failed"
ftp --output "$TMP/check" "$FTP_URL/.htaccess" && cmp -s "$TMP/new" "$TMP/check" || restore "The uploaded file doesn't match"
pass "Uploaded the new .htaccess"

sleep 3
echo "Site after the change:"
site_ok || restore "The site stopped answering normally"
pass "The site still works"

# 4. Is the header actually sent?
cc="$(curl -sI --max-time 30 "$SITE_URL/sams-big-brain-run?nc=$(date +%s)" | tr -d '\r' | grep -i '^cache-control:' || true)"
if printf '%s' "$cc" | grep -qi 'no-cache'; then
  pass "Pages now send: ${cc#*: }"
else
  echo "NOTE  Pages don't send the no-cache header (${cc:-no Cache-Control at all}). mod_headers may be off on this host, so ask them to turn off caching for HTML"
fi
echo "Done. Pages the cache already holds clear when they expire, or when someone clears the NGINX cache in cPanel."
