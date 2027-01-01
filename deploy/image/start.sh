#!/bin/sh
# Start of the web image. API_URL is the address of the API, for example https://api.example.org or https://example.org/api.
# PUBLISHER_* and MODERATION_CONTACT are printed in the legal pages, see README.
# SITE_URL is the origin of this site, for example https://example.org: without it, no search engine is let in.
# PAGES_URL is the origin where the pages for search engines are read, API_URL if empty; needed when
# that has a path. Inside a private network it can be http://name:port.
# LOCAL_API=1 also accepts http:// on this machine or a private network, to try the image.
set -eu

refuse() {
  echo "$1" >&2
  exit 1
}

api=${API_URL:-}
[ -n "$api" ] || refuse 'API_URL is missing: set it to the address of the API, for example https://api.example.org or https://example.org/api'
# First, because grep reads line by line. Nothing that passes means anything to sed, nginx or HTML.
case $api in *[!a-z0-9.:/_-]*) refuse 'API_URL must be in lower case, without spaces, query or password' ;; esac

name='[a-z0-9]([a-z0-9.-]*[a-z0-9])?'
port='(:[0-9]{1,5})?'
path='(/[a-z0-9][a-z0-9_-]*)*'
private='(localhost|127(\.[0-9]+){3}|10(\.[0-9]+){3}|192\.168(\.[0-9]+){2}|172\.(1[6-9]|2[0-9]|3[01])(\.[0-9]+){2})'
api=${api%/}
local=
if ! echo "$api" | grep -Eq "^https://$name$port$path$"; then
  [ "${LOCAL_API:-}" = 1 ] || refuse 'API_URL must look like https://api.example.org or https://example.org/api: https, and a simple path at most'
  echo "$api" | grep -Eq "^http://$private$port$path$" || refuse 'API_URL must be https, or http on this machine or a private network'
  local=1
fi

public=${SITE_URL:-}
case $public in *[!a-z0-9.:/-]*) refuse 'SITE_URL must be an origin in lower case, without spaces, path or password' ;; esac
[ -z "$public" ] || echo "$public" | grep -Eq "^https://$name$port$" ||
  refuse 'SITE_URL must look like https://example.org: https, and nothing after the name but a port'
pages=${PAGES_URL:-$api}
case $pages in *[!a-z0-9.:/_-]*) refuse 'PAGES_URL must be an origin in lower case, without spaces, path or password' ;; esac
# Behind a path, the proxy in front may keep the pages to itself: a public site says where they are.
[ -z "$public" ] || [ -n "${PAGES_URL:-}" ] || ! echo "$api" | grep -Eq '://[^/]+/' ||
  refuse 'PAGES_URL is missing: with a path in API_URL, set it to the address of the API on the private network, for example http://backend:8080'
[ -z "${PAGES_URL:-}" ] || echo "$pages" | grep -Eq "^https?://$name$port$" ||
  refuse 'PAGES_URL must look like http://backend:8080: nothing after the name but a port'

site=/etc/nginx/trajeo
out=/tmp/trajeo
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
  printf '<meta name="trajeo-%s" content="%s" />\n' "$name" "$(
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

sed -e "s|name=\"trajeo-api\" content=\"\"|name=\"trajeo-api\" content=\"$api\" data-local=\"$local\"|" \
  -e "/name=\"trajeo-api\"/r $out/publisher.html" "$site/index.html" >"$out/index.html"
grep -q "content=\"$api\"" "$out/index.html"

# In a policy, a path covers what is below it only when it ends with a slash.
allowed=$api
echo "$api" | grep -Eq '^https?://[^/]+$' || allowed=$api/
# The rules under /* in deploy/_headers, with this API.
sed -n '/^\/\*$/,/^$/s/^  \([A-Za-z-]*\): \(.*\)$/add_header \1 "\2" always;/p' "$site/_headers" |
  sed "s|https://api.example.org|$allowed|g; s|wss://api.example.org|ws${allowed#http}|g" >"$out/headers.conf"
grep -q "Content-Security-Policy .* ws${allowed#http} " "$out/headers.conf"
# The pages of the API come with their own policy, stricter, and their own word for the robots.
grep -v '^add_header Content-Security-Policy ' "$out/headers.conf" >"$out/page-headers.conf"
# An empty value sends no header.
echo 'add_header X-Robots-Tag $robots always;' | tee -a "$out/headers.conf" >>"$out/page-headers.conf"

# The build wrote it from identity.json.
app=$(sed -n 's|.*<title>\(.*\)</title>.*|\1|p' "$out/index.html")
[ -n "$app" ]
# The first page says what the app is while it loads, and to those who do not run it: once in each language.
robots=
if [ -z "$public" ]; then
  robots=noindex
  echo 'SITE_URL is not set: this site asks search engines not to index it.' >&2
fi
for language in fr nl en; do
  for part in head body public; do
    sed "s|@SITE@|$public|g; s|@APP@|$app|g" "$site/home/$part.$language.html" >"$out/home-$part.html"
  done
  [ -n "$public" ] || : >"$out/home-public.html"
  sed -e "/<meta name=\"description\"/{
r $out/home-head.html
r $out/home-public.html
d
}" -e '/<title>/d' -e "s|<html lang=\"[a-zA-Z-]*\"|<html lang=\"$language\"|" -e "/<div id=\"root\">/{
s|<div id=\"root\">|&<!-- intro -->|
}" "$out/index.html" | awk -v intro="$out/home-body.html" '
  { at = index($0, "<!-- intro -->") }
  at { printf "%s", substr($0, 1, at - 1); while ((getline line < intro) > 0) printf "%s", line; print substr($0, at + 14); next }
  { print }' >"$out/home.$language.html"
  [ "$(grep -c '<title>' "$out/home.$language.html")" = 1 ] && grep -q '<h1>' "$out/home.$language.html" &&
    grep -q 'name="description"' "$out/home.$language.html" && grep -q "<html lang=\"$language\"" "$out/home.$language.html"
done

# The page of a stop. The first block is what stays when the API has no name for it; see preview.conf.
sed -e "/<meta name=\"description\"/{
i <!--# block name=\"plain\" -->
a <title>$app</title><!--# endblock --><!--# include virtual=\"/preview\" stub=\"plain\" -->
}" -e '/<title>/d' -e 's|<html lang="[a-zA-Z-]*"|<html lang="<!--# echo var="shared_language" -->"|' "$out/index.html" >"$out/stop.html"
grep -q '<html lang="<!--# echo' "$out/stop.html"
[ "$(grep -c '<title>' "$out/stop.html")" = 1 ] && grep -q '^<!--# block name="plain" -->$' "$out/stop.html"

# Name servers of this machine: the address of the API is looked up while running. An IPv6 one needs brackets.
servers=$(awk '$1 == "nameserver" { sub(/%.*/, "", $2); print index($2, ":") ? "[" $2 "]" : $2 }' /etc/resolv.conf | tr '\n' ' ')
cat >"$out/site.conf" <<END
resolver ${servers:-127.0.0.11} valid=60s;
map \$host \$pages_origin { default $pages; }
map \$host \$site_robots { default "$robots"; }
END

exec nginx -c "$site/nginx.conf" -g 'daemon off;'
