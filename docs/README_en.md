# Ctrl+Enter Sender

A Chrome extension that enables sending messages with `Ctrl+Enter` and inserting newlines with `Enter` on various chat applications and websites.

## Features

- **Send with Ctrl+Enter**: Sends the message immediately when `Ctrl+Enter` (or `Cmd+Enter` on Mac) is pressed.
- **Newline with Enter**: Prevents the default send behavior of the `Enter` key and inserts a newline instead.
- **Wide Compatibility**: Works out-of-the-box with popular platforms like:
  - ChatGPT / Claude / Gemini (Web `gemini.google.com`) / Perplexity / Grok
  - Slack / Discord / Microsoft Teams / Google Chat & Meet
  - Facebook Messenger / DeepSeek / z.ai
  - And many others!
- **Smart Detection**: Automatically detects multi-line text inputs and content-editable areas.
- **Customizable**:
  - Enable/Disable per domain.
  - Some sites (X/Twitter, Google Search, etc.) are disabled by default.

## Installation

### From Source

1. Clone this repository.
2. Install dependencies:
   ```bash
   pnpm install
   ```
3. Build the extension:
   ```bash
   pnpm run build
   ```
4. Open Chrome and navigate to `chrome://extensions/`.
5. Enable "Developer mode" in the top right corner.
6. Click "Load unpacked" and select the `dist` folder generated in the project directory.

## Usage

Once installed, the extension works automatically on supported sites.

- **Ctrl+Enter (Cmd+Enter on Mac)**: Send message.
- **Enter**: Insert newline.

### Popup Menu

Click the extension icon in the toolbar to access settings for the current site:

- **Enable/Disable**: Toggle the extension for the current domain.

### Options Page

Right-click the extension icon and select "Options" to view and manage settings for all domains.

- **Default Configured Domains**: Domains that are disabled by default (X/Twitter, Google Search, etc.)
- **User Configured Domains**: Domains configured by the user
- **Reset All Button**: Reset all settings to the initial installation state

## Known Limitations

- **Built-in "Gemini in Chrome" side panel (`chrome://glic` / `chrome-untrusted://glic`)**: Due to Chromium's security boundaries, extensions cannot inject content scripts into Chrome's internal privileged UI. Please use the web version at [gemini.google.com](https://gemini.google.com/) in a regular browser tab, which is supported by a dedicated adapter.
- **Browser internal pages / Web Store**: Extensions cannot run on `chrome://`, `chrome-untrusted://`, `edge://`, or Chrome Web Store pages.

## Development

This project is built with:

- [React](https://reactjs.org/)
- [TypeScript](https://www.typescriptlang.org/)
- [Vite](https://vitejs.dev/)
- [CRXJS Vite Plugin](https://crxjs.dev/vite-plugin)

### Commands

- `pnpm run dev`: Start the development server (HMR support).
- `pnpm run build`: Build the extension for production.

## Internationalization

This extension supports 30+ languages. The appropriate language is automatically selected based on your browser's language settings.


## Changelog

### v1.3.3 (2026-02-18)

- **IME Bug Fix**: Fixed an issue where the Enter key during IME composition (e.g., Japanese input) was incorrectly processed as a newline.
- **UI Improvements**: Added a toggle switch to the popup menu to switch between "Blacklist Mode (Default ON)" and "Whitelist Mode (Default OFF)".
- **i18n Enhancements**: Improved and applied translations for all 34 supported languages.

### v1.3.2 (2026-02-12)

- **Site Adapter Architecture**: Completely rewritten internal engine with isolated site-specific logic. This prevents regressions where fixing one site breaks another. See [Architecture Explanation](ARCHITECTURE_en.md) for details.
- **New Supported Sites**: Added support for Gemini, Grok, DeepSeek, Perplexity, Telegram, Discord, Slack, Microsoft Teams, WeChat, z.ai, and more.
- **Onboarding & UI**: Improved onboarding text and layout.
- **i18n**: Fully localized UI.

## License

[MIT License](../LICENSE)
