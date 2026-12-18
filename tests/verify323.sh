#!/bin/sh
# Point PLAYWRIGHT_MODULE at Playwright and CHROME_PATH at an installed Chromium browser if needed.
set -eu
cd "$(dirname "$0")/.."
export PYTHONDONTWRITEBYTECODE=1
out="${1:-$(mktemp -d)}"
mkdir -p "$out"
export BUNDLE="$out/package"
echo "Synthetic test output $out"
python3 build_production_v323.py
unzip -oq ../国内托管上传包/jhss-baofen_V3.23.zip -d "$BUNDLE"
python3 -m unittest discover -s tests -v
node --test tests/*.test.cjs
node --test tests/security323.cjs
node tests/concurrency.cjs "$BUNDLE/edge-functions/api/cloud-state.js"
node tests/work-order-browser.cjs
node tests/report-browser.cjs "$out/reports"
POLL_CHECK=1 node tests/browser323.cjs "$out/browser"
python3 tests/security323.py "$out/browser"
