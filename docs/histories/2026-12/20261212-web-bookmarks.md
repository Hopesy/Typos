# 2026-12-12 独立网址通用书签

## 目标与取舍

用户以编辑器中独占段落的 GitHub 链接为例，随后明确参考 [Notion 网页书签](https://www.notion.com/help/embed-and-connect-other-apps)，要求通用方案。采用网页公开元数据与可点击的原链接，取消按站点分别适配的设想。日常四列摘要墙保留紧凑链接，时间线显示书签。

共用 `ArticleBody` 对原 HTML 做渐进增强，编辑器、已有文章缓存和日常时间线共用展现规则。书签图片排除在正文灯箱之外。服务端加入有来源校验的元数据接口，直接声明锁文件已有的 parse5 和 ipaddr.js。无数据库迁移。实现与缓存约定见[渲染专题](../../design/rendering.md#独立网址书签)。

## 本次验证

- 基线 `af1864f` 加本地工作区。Node 22.16.0 全量 ESLint、TypeScript、Vitest（18 文件 54 项）、Next 生产构建通过。新增用例覆盖网页字段优先级、相对资源地址、普通 HTML 与无效地址。
- Chrome 实测隔离 libSQL 库。GitHub Lite 仓库和 Next.js 首页从普通编辑器切至沉浸，返回并本地发布，再以独立访客打开文章，卡片与原网址一致。封面打开对应网页，段内链接、命名链接、列表、引用和代码维持原样。日常时间线、明暗主题、390px 和 320px 视口检查通过。
- 真实外站图片曾临时断开，卡片继续显示文字与网址。可控响应验证缺失元数据、慢请求返回时正文已改、标题按纯文本展示。访客直接请求草稿和请求正文以外地址均被拒绝。
- 本地 Miniflare 以项目兼容日期和受控外站响应运行书签提取模块，检查重定向、地址过滤、大小限制和实例内缓存。完整 OpenNext Linux 构建、线上 Cloudflare 行为和真机 Safari 尚未验证。

证据保留于 `.Typos-temp/link-preview/`，含 `split.png`、`article-light.png`、`mobile390.png`、`results.json` 及检查记录。保留本地预览供复看，后续见[当前计划](../../exec-plans/active/2026-11-13-project-hardening.md)。

## 复看调整

用户要求命名链接在默认状态下着色，卡片高度缩减四分之一。调整 `globals.css` 的正文强调色、文字行数、间距和缩略图尺寸。ego-browser 空间 40 测得 GitHub Lite 与 Next.js 两张卡片均从 122px 降至约 91.7px，命名链接「项目文档」在浅色和深色下分别为 `#A94F35`、`#93C5FD`。390px 和 320px 视口下卡片均为 91px，页面无横向溢出。此轮生产构建含类型检查、差异检查通过；单测和 ESLint 沿用上轮结果。截图与构建输出位于 `.Typos-temp/link-preview/view-1212/`。
