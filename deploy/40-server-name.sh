#!/bin/sh
set -eu
printf '%s' "${SERVER_NAME:-}" > /usr/share/nginx/html/server-name.txt
