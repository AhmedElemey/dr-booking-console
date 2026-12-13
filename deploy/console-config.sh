#!/bin/sh
# Runs before nginx starts (the nginx image executes every /docker-entrypoint.d/*.sh first).
#
# Two things depend on where the backend is, and neither is known when the image is built:
#   - /config.js tells the browser which origin to call, so one image serves any environment;
#   - the Content-Security-Policy has to allow that origin and nothing else.
set -eu

backend_url="${BACKEND_URL:-}"
backend_url="${backend_url%/}"

case "$backend_url" in
    http://* | https://*) ;;
    *)
        echo "BACKEND_URL must be an absolute http(s) URL, for example https://moonlight-backend-test.onrender.com (got '$backend_url')." >&2
        exit 1
        ;;
esac

cat > /usr/share/nginx/html/config.js <<CONFIG
window.__CONSOLE_CONFIG__ = { apiBaseUrl: "${backend_url}" };
CONFIG

mkdir -p /etc/nginx/snippets
cat > /etc/nginx/snippets/console-headers.conf <<HEADERS
add_header X-Content-Type-Options "nosniff" always;
add_header X-Frame-Options "DENY" always;
add_header Referrer-Policy "no-referrer" always;
add_header X-Robots-Tag "noindex, nofollow" always;
add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
add_header Content-Security-Policy "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self' ${backend_url}; frame-ancestors 'none'; base-uri 'self'; form-action 'self'" always;
HEADERS

echo "console: backend at ${backend_url}"
