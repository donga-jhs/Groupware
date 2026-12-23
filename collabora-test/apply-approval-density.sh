#!/usr/bin/env bash
set -euo pipefail

source_dir=$(cd "$(dirname "$0")" && pwd)
branding=/usr/share/coolwsd/browser/dist/branding.css
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT

docker cp "collabora:$branding" "$work/original.css"
sed '/^\/\* Groupware approval density \*\/$/,$d' "$work/original.css" > "$work/branding.css"
printf '\n/* Groupware approval density */\n' >> "$work/branding.css"
cat "$source_dir/approval-density.css" >> "$work/branding.css"
chmod 644 "$work/branding.css"
docker cp "$work/branding.css" "collabora:$branding"
