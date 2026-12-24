#!/bin/sh
# Start of the web image. API_URL is the origin of the API, for example https://api.example.org.
# PUBLISHER_* and MODERATION_CONTACT are printed in the legal pages, see README.
# LOCAL_API=1 also accepts http:// on this machine or a private network, to try the image.
set -eu

refuse() {
  echo "$1" >&2
  exit 1
}

api=${API_URL:-}
[ -n "$api" ] || refuse 'API_URL is missing: set it to the address of the API, for example https://api.example.org'
# First, because grep reads line by line. Nothing that passes means anything to sed, nginx or HTML.
case $api in *[!a-z0-9.:/-]*) refuse 'API_URL must be an origin in lower case, without spaces, path or password' ;; esac

name='[a-z0-9]([a-z0-9.-]*[a-z0-9])?'
port='(:[0-9]{1,5})?'
private='(localhost|127(\.[0-9]+){3}|10(\.[0-9]+){3}|192\.168(\.[0-9]+){2}|172\.(1[6-9]|2[0-9]|3[01])(\.[0-9]+){2})'
local=
if ! echo "$api" | grep -Eq "^https://$name$port$"; then
  [ "${LOCAL_API:-}" = 1 ] || refuse 'API_URL must look like https://api.example.org: https, and nothing after the name but a port'
  echo "$api" | grep -Eq "^http://$private$port$" || refuse 'API_URL must be https, or http on this machine or a private network'
  local=1
fi

site=/etc/nginx/navibee
out=/tmp/navibee
mkdir -p "$out"

missing=
# setting NAME VALUE LENGTH [PATTERN]: one <meta> of index.html, read by src/lib/runtimeConfig.web.ts.
setting() {
  # Also refuses a line break, even the last one, which $() drops.
  [ "$2" = "$(printf %s "$2" | tr -d '\000-\037\177')" ] || refuse "$1 must be one line, without control characters"
  [ "${#2}" -le "$3" ] || refuse "$1 is too long: $3 characters at most"
  value=$(printf %s "$2" | sed 's/^ *//; s/ *$//')
  if [ -z "$value" ]; then
    # Not every publisher has a VAT number.
    [ "$1" = PUBLISHER_VAT_NUMBER ] || missing="$missing $1"
    return
  fi
  [ -z "${4:-}" ] || echo "$value" | grep -Eq "$4" || refuse "$1 is malformed"
  name=$(echo "$1" | tr 'A-Z_' 'a-z-')
  printf '<meta name="navibee-%s" content="%s" />\n' "$name" "$(
    printf %s "$value" | sed "s/&/\&amp;/g; s/</\&lt;/g; s/>/\&gt;/g; s/\"/\&quot;/g; s/'/\&#39;/g"
  )" >>"$out/publisher.html"
}
: >"$out/publisher.html"
setting PUBLISHER_NAME "${PUBLISHER_NAME:-}" 120
setting PUBLISHER_ADDRESS "${PUBLISHER_ADDRESS:-}" 250
setting PUBLISHER_EMAIL "${PUBLISHER_EMAIL:-}" 254 '^[^[:space:]@<>"]+@[^[:space:]@<>"]+\.[^[:space:]@<>"]+$'
setting PUBLISHER_COMPANY_NUMBER "${PUBLISHER_COMPANY_NUMBER:-}" 40 '^[A-Za-z0-9][A-Za-z0-9 ./-]*$'
setting PUBLISHER_VAT_NUMBER "${PUBLISHER_VAT_NUMBER:-}" 40 '^[A-Za-z0-9][A-Za-z0-9 ./-]*$'
setting PUBLISHER_HOSTING "${PUBLISHER_HOSTING:-}" 250
setting MODERATION_CONTACT "${MODERATION_CONTACT:-}" 250
if [ -n "$missing" ]; then
  echo "WARNING: the legal pages are incomplete. Before opening this site to the public, set:$missing" >&2
fi

sed -e "s|name=\"navibee-api\" content=\"\"|name=\"navibee-api\" content=\"$api\" data-local=\"$local\"|" \
  -e "/name=\"navibee-api\"/r $out/publisher.html" "$site/index.html" >"$out/index.html"
grep -q "content=\"$api\"" "$out/index.html"

# The rules under /* in deploy/_headers, with this API.
sed -n '/^\/\*$/,/^$/s/^  \([A-Za-z-]*\): \(.*\)$/add_header \1 "\2" always;/p' "$site/_headers" |
  sed "s|https://api.example.org|$api|g; s|wss://api.example.org|ws${api#http}|g" >"$out/headers.conf"
grep -q "Content-Security-Policy .* ws${api#http} " "$out/headers.conf"

exec nginx -c "$site/nginx.conf" -g 'daemon off;'
