# Ctrl+Enter Sender

一个Chrome扩展，可在各种聊天应用程序和网站上使用 `Ctrl+Enter` 发送消息，使用 `Enter` 插入换行。

## 功能

- **Ctrl+Enter 发送**: 按下 `Ctrl+Enter`（Mac上为 `Cmd+Enter`）时，消息会立即发送。
- **Enter 换行**: 阻止 `Enter` 键的默认发送行为，改为插入换行。
- **广泛兼容性**: 可在以下流行平台上开箱即用：
  - ChatGPT / Claude / Gemini (网页版 `gemini.google.com`) / Perplexity / Grok
  - Slack / Discord / Microsoft Teams / Telegram Web / Google Chat・Meet
  - Facebook Messenger / DeepSeek / z.ai
  - 以及更多！
- **智能检测**: 自动检测多行文本输入框、content-editable 区域、Open Shadow DOM 及 iframe 内的编辑器。
- **可自定义**:
  - 可按域名启用/禁用
  - **激活模式切换**: 支持黑名单模式（默认开启，仅排除部分网站）和白名单模式（默认关闭，仅在目标网站启用）

## 安装

### 从源代码安装

1. 克隆此仓库。
2. 安装依赖项：
   ```bash
   pnpm install
   ```
3. 构建扩展：
   ```bash
   pnpm run build
   ```
4. 打开Chrome并导航到 `chrome://extensions/`。
5. 在右上角启用"开发者模式"。
6. 点击"加载未打包的扩展程序"，选择项目目录中生成的 `dist` 文件夹。

## 使用方法

安装后，扩展会在支持的网站上自动工作。

- **Ctrl+Enter（Mac上为Cmd+Enter）**: 发送消息
- **Enter**: 插入换行

### 弹出菜单

点击工具栏中的扩展图标可访问当前网站的设置：

- **激活模式切换**: 在黑名单模式（默认开启）和白名单模式（默认关闭）之间切换
- **启用/禁用**: 切换当前域名的扩展启用状态
- **帮助 (`?`)**: 重新显示引导指南

### 选项页面

右键点击扩展图标并选择"选项"可查看和管理所有域名的设置。

- **激活模式切换**: 选择黑名单模式或白名单模式
- **默认配置的域名**: 黑名单模式下默认禁用的域名（X/Twitter、Google搜索、Google文档等），或白名单模式下默认启用的域名
- **用户配置的域名**: 用户配置的域名
- **初始化按钮**: 将所有设置重置为初始安装状态

## 已知限制

- **Chrome 内置“询问 Gemini”侧边栏 (`chrome://glic` / `chrome-untrusted://glic`)**: 受 Chromium 安全边界限制，扩展程序无法向 Chrome 内部特权 UI 注入内容脚本，因此无法在该界面生效。请在普通浏览器标签页中使用网页版 [gemini.google.com](https://gemini.google.com/)（已通过专用适配器支持）。
- **浏览器内部页面 / 应用商店**: 扩展程序无法在 `chrome://`、`chrome-untrusted://`、`edge://` 或 Chrome 网上应用店页面中运行。

## 开发

此项目使用以下技术构建：

- [React](https://reactjs.org/)
- [TypeScript](https://www.typescriptlang.org/)
- [Vite](https://vitejs.dev/)
- [CRXJS Vite Plugin](https://crxjs.dev/vite-plugin)
- [Jest](https://jestjs.io/) / [Playwright](https://playwright.dev/)

### 命令

- `pnpm run dev`: 启动开发服务器（支持HMR）
- `pnpm run build`: 构建生产版本的扩展（`tsc && vite build`）
- `pnpm test`: 运行 Jest 单元测试
- `pnpm run lint`: 运行 ESLint 检查
- `pnpm run test:e2e:mock`: 运行无需登录的 Playwright 本地模拟 E2E 测试
- `pnpm run test:e2e:live`: 运行真实网站巡检 E2E 测试（详情请参阅 [E2E 指南](../e2e/README.md)）

## 国际化

此扩展支持30多种语言。会根据浏览器的语言设置自动选择适当的语言。

## 更新日志

### v1.3.5 (2026-12-04)

- **修复 ChatGPT 新建对话后台发送问题**: 将内容脚本设为 `document_start` 同步 IIFE 并通过 `window` 捕获，确保先于 ChatGPT 原生后台发送快捷键拦截事件。
- **新增 Gemini 网页版 / Telegram Web 适配器**: 新增 `gemini.google.com` 与 `web.telegram.org` 专用适配器。
- **站点与核心修复**: 适配 Perplexity（移除 `#ask-input` 后的新版结构）和 Microsoft Teams v2（`sendMessageCommands-send`），增强 Open Shadow DOM、`all_frames` iframe、`defaultAdapter` 子元素检测与 `migrateStorage` 模式保留。
- **测试与 E2E 自动化**: 扩充 Jest 单元测试（47 项），新增 ESLint 配置，并构建包含日语输入法确认检查的双层 Playwright E2E 套件。

### v1.3.4 (2026-04-03)

- **支持 Perplexity.ai**: 引入 `perplexityAdapter` 与 `nativeSendKey: 'none'`，在不干扰原生 `Cmd/Ctrl+Enter` 发送的情况下支持 `Enter` 换行。

### v1.3.3 (2026-02-18)

- **修复输入法 (IME) Bug**: 修复了在使用输入法（如日语输入）时，确认输入的 Enter 键被错误处理为换行的问题。
- **UI 改进**: 在弹出菜单中添加了切换开关，可在“黑名单模式（默认开启）”和“白名单模式（默认关闭）”之间切换。
- **国际化增强**: 改进并应用了所有 34 种支持语言的翻译。

### v1.3.2 (2026-02-12)

- **站点适配器架构**: 重写了内部引擎，完全隔离了特定于站点的逻辑。这防止了修复一个站点导致另一个站点崩溃的问题。详情请参阅 [架构说明](ARCHITECTURE_zh_CN.md)。
- **新增支持站点**: 添加了对 Gemini, Grok, DeepSeek, Perplexity, Telegram, Discord, Slack, Microsoft Teams, WeChat, z.ai 等的支持。
- **入门指南与UI**: 改进了入门指南的文本和布局。
- **国际化**: UI全面本地化。

## 许可证

[MIT License](../LICENSE)
