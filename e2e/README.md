# E2E 自動動作確認ガイド

手作業（スプレッドシート記入）の代わりに、Playwright + ビルド済み `./dist` 拡張機能で Enter / Cmd+Enter（Ctrl+Enter）の挙動を自動検証するスイートです。

## 2つのテスト層

1. **ローカルモック E2E (`pnpm run test:e2e:mock`)**
   - ログイン不要・完全オフライン対応。
   - ビルド済み `./dist` 拡張機能を読み込み、以下を実ブラウザで検証します：
     - ChatGPT 新規チャット模擬（`https://chatgpt.com/` 上でページ側 `window` capture バックグラウンド送信を阻止できること）
     - Open Shadow DOM 内の入力欄
     - クロスオリジン `<iframe>` 内の入力欄
     - Gemini Web (`https://gemini.google.com/app`)・汎用 `contenteditable` 子要素 `<p>`
     - 同一オリジン `<iframe>` での二重改行防止
2. **実サイト自動巡回 E2E (`pnpm run test:e2e:live`)**
   - 永続テストプロファイル（既定: `~/.ctrl-enter-sender-e2e-profile`）にセッションを保存し、毎回の動作確認をコマンド 1 発で自動実行します。
   - 実行ごとに `e2e/reports/` 配下へ Markdown レポートと **Excel で開ける UTF-8 BOM 付き CSV レポート** を出力します。

---

## 初回セットアップ（ログイン 1 回だけ）

```bash
pnpm run build
pnpm run test:e2e:login
```

ブラウザが立ち上がり各サイトのタブが開くので、ログインが必要なサイトだけ普通にログインし、終わったらターミナルで Enter を押してください。

> **Discord / Slack / Teams / Telegram 等もテストしたい場合**
> [sites.example.json](sites.example.json) を `e2e/sites.local.json` にコピーして、テスト用の安全なチャンネル URL（自分用 DM 等）を設定してください。`e2e/sites.local.json` は `.gitignore` 対象です。

---

## 毎回の動作確認コマンド

```bash
# 1. ビルド＋全実サイト自動チェック（短いテスト文を実際に送信して画面遷移まで確認）
pnpm run build && pnpm run test:e2e:live

# 履歴を汚さず送信APIの発火意図だけ確認したい場合（ドライラン）
pnpm run test:e2e:live -- --dry-run

# 特定サイトだけ確認したい場合
pnpm run test:e2e:live -- --site=chatgpt,gemini
```

## Google ログイン等が Playwright 同梱 Chromium で弾かれる場合

macOS の通常の Google Chrome を専用テストプロファイル＋デバッグポート 9222 で起動し、そこへ接続できます：

```bash
# ターミナル 1（初回のみ chrome://extensions/ から dist を読み込む）
./e2e/launch-chrome-cdp.sh

# ターミナル 2
pnpm run test:e2e:live -- --cdp=http://localhost:9222
```
