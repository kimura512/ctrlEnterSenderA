# Ctrl+Enter Sender

様々なチャットアプリケーションやウェブサイトで、`Ctrl+Enter`でメッセージを送信し、`Enter`で改行を挿入できるようにするChrome拡張機能です。

## 機能

- **Ctrl+Enterで送信**: `Ctrl+Enter`（Macでは`Cmd+Enter`）を押すと、メッセージが即座に送信されます。
- **Enterで改行**: `Enter`キーのデフォルトの送信動作を防ぎ、代わりに改行を挿入します。
- **幅広い互換性**: 以下のような人気プラットフォームで、すぐに動作します：
  - ChatGPT / Claude / Gemini (Web版 `gemini.google.com`) / Perplexity / Grok
  - Slack / Discord / Microsoft Teams / Google Chat・Meet
  - Facebook Messenger / DeepSeek / z.ai
  - その他多数！
- **スマート検出**: 複数行テキスト入力欄やcontent-editableエリアを自動検出します。
- **カスタマイズ可能**:
  - ドメインごとに有効/無効を切り替え可能
  - 一部のサイト（X/Twitter、Google検索など）はデフォルトで無効

## インストール

### ソースから

1. このリポジトリをクローンします。
2. 依存関係をインストールします：
   ```bash
   pnpm install
   ```
3. 拡張機能をビルドします：
   ```bash
   pnpm run build
   ```
4. Chromeを開き、`chrome://extensions/`に移動します。
5. 右上の「デベロッパーモード」を有効にします。
6. 「パッケージ化されていない拡張機能を読み込む」をクリックし、プロジェクトディレクトリ内に生成された`dist`フォルダを選択します。

## 使用方法

インストール後、拡張機能は対応サイトで自動的に動作します。

- **Ctrl+Enter (MacではCmd+Enter)**: メッセージを送信
- **Enter**: 改行を挿入

### ポップアップメニュー

ツールバーの拡張機能アイコンをクリックすると、現在のサイトの設定にアクセスできます：

- **有効/無効**: 現在のドメインで拡張機能を有効/無効に切り替え

### オプションページ

拡張機能アイコンを右クリックして「オプション」を選択すると、すべてのドメインの設定を表示・管理できます。

- **初期設定済みドメイン**: デフォルトで無効になっているドメイン（X/Twitter、Google検索など）
- **ユーザー設定ドメイン**: ユーザーが設定したドメイン
- **初期化ボタン**: すべての設定をインストール時の状態に戻す

## 既知の制約

- **Chrome 組み込みの「Gemini に相談」（Chrome サイドパネル / `chrome://glic`・`chrome-untrusted://glic`）**: Chrome のセキュリティ仕様により、ブラウザ内部の特権 UI には拡張機能の Content Script を注入できないため本拡張機能は動作しません。通常のブラウザタブで Web 版 [gemini.google.com](https://gemini.google.com/) を開いた場合は専用アダプターで対応しています。
- **Chrome 内部ページ・Web ストア・ブラウザ標準 UI**: `chrome://`、`chrome-untrusted://`、`edge://`、Chrome ウェブストア上では拡張機能は動作しません。

## 開発

このプロジェクトは以下の技術で構築されています：

- [React](https://reactjs.org/)
- [TypeScript](https://www.typescriptlang.org/)
- [Vite](https://vitejs.dev/)
- [CRXJS Vite Plugin](https://crxjs.dev/vite-plugin)

### コマンド

- `pnpm run dev`: 開発サーバーを起動（HMR対応）
- `pnpm run build`: 本番用に拡張機能をビルド

## 多言語対応

この拡張機能は30以上の言語に対応しています。ブラウザの言語設定に応じて自動的に適切な言語が選択されます。


## 更新履歴

### v1.3.3 (2026-02-18)

- **IME入力バグ修正**: 日本語入力（IME）での変換確定時のEnterキーが、誤って改行として処理される問題を修正しました。
- **UI改善**: ポップアップメニューに「ブラックリストモード（デフォルトON）」「ホワイトリストモード（デフォルトOFF）」の切替トグルを追加しました。
- **i18n強化**: 全34言語の翻訳を改善・適用しました。

### v1.3.2 (2026-02-12)

- **サイトアダプターアーキテクチャ**: 内部エンジンを刷新し、サイトごとのロジックを完全に分離しました。これにより、あるサイトの修正が他のサイトに影響を与えることを防ぎます。詳細な設計については [アーキテクチャ解説](ARCHITECTURE_ja.md) をご覧ください。
- **対応サイトの追加**: Gemini, Grok, DeepSeek, Perplexity, Telegram, Discord, Slack, Microsoft Teams, WeChat, z.ai などをサポート。
- **オンボーディングとUI**: テキストとレイアウトを改善。
- **多言語対応**: UI全体を多言語化。

## ライセンス

[MIT License](../LICENSE)
