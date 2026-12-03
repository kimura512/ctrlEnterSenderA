#!/usr/bin/env bash
set -euo pipefail

# Googleログイン等でPlaywright同梱Chromiumが弾かれる場合のフォールバック起動スクリプト
# 専用プロファイル＋デバッグポート9222で通常のGoogle Chromeを起動する

PROFILE_DIR="${E2E_PROFILE_DIR:-$HOME/.ctrl-enter-sender-e2e-chrome-profile}"
CHROME_APP="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"

if [[ ! -x "$CHROME_APP" ]]; then
  echo "エラー: Google Chrome が見つかりません: $CHROME_APP" >&2
  exit 1
fi

echo "専用プロファイルで Google Chrome を起動します: $PROFILE_DIR"
echo "初回のみ chrome://extensions/ でデベロッパーモードをONにし、dist フォルダを読み込んでください。"
echo "起動後、別ターミナルで以下を実行できます:"
echo "  pnpm run test:e2e:live -- --cdp=http://localhost:9222"

exec "$CHROME_APP" \
  --user-data-dir="$PROFILE_DIR" \
  --remote-debugging-port=9222 \
  --no-first-run \
  --no-default-browser-check
