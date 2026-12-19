# API 与 Token 契约

Typos 的单管理员在后台创建密钥。脚本、Agent 和个人客户端通过 HTTPS 使用 Bearer Token。站点的 `GET /api/v1/openapi.json` 公开提供 OpenAPI 3.1 描述，按[路由注册表](../../src/lib/api/resources.ts)生成。各操作的 `x-any-of-scopes` 列出入口允许的权限，文章还要核对目标状态和归属。

## Agent 接入

1. 在后台「密钥 → 新建密钥」选择「AI 写作助手」。给每个客户端单独命名，设置有效期、每分钟请求上限和文章范围。
2. 将一次性显示的密钥保存到客户端的私密环境变量 `TYPOS_TOKEN`。用 `TYPOS_URL` 指定自己的 HTTPS 站点根地址，末尾省略斜杠。密钥只放在授权头中，避免进入提示词、命令历史、公开前端、仓库或日志。
3. 首先查询身份，核对 `scopes`、`postRange`、`expiresAt` 和 `rateLimit`。根据授权提交内容，保存成功响应中的标识以便后续编辑。

```bash
curl -fsS "$TYPOS_URL/api/v1/me" -H "Authorization: Bearer $TYPOS_TOKEN"
```

下面的 JSON 示例创建一篇私密文章。使用同一 slug 更新时，传完整正文和希望保留的元数据。

```bash
curl -fsS "$TYPOS_URL/api/v1/posts" \
  -H "Authorization: Bearer $TYPOS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"slug":"reading-notes","title":"读书笔记","category":["阅读"],"content":"# 读书笔记\n\n正文","adminOnly":true}'
```

也可从 `post.md` 提交 Markdown，文件开头可选 YAML frontmatter。

```markdown
---
title: 读书笔记
slug: reading-notes
date: 2026-12-19
category: [阅读, 随笔]
adminOnly: true
---

# 读书笔记

正文。
```

```bash
curl -fsS "$TYPOS_URL/api/v1/posts" \
  -H "Authorization: Bearer $TYPOS_TOKEN" \
  -H "Content-Type: text/markdown" --data-binary @post.md
```

写作助手默认可读取公开文章、新建私密文章、完整更新自己创建且仍私密的文章。需要回读草稿时加选「文章 → 读取私密」，范围保持「仅此密钥创建的文章」。管理员在后台检查并发布，通过该预设发起的后续编辑会收到 403。待审内容使用现有 `admin_only` 标记，编辑器的本机草稿独立存储。

## 权限与范围

权限及预设以 [api-permissions.ts](../../src/lib/api-permissions.ts) 为准。每次调用按当前授权判断。缺少相应权限时默认拒绝。

| 预设 | 授权 | 文章范围 |
| --- | --- | --- |
| 只读访问 | 公开文章、日常、瞬间的读取 | 仅自己 |
| AI 写作助手 | `posts:read`、`posts:create`、`posts:update` | 仅自己 |
| 自动发布 | `posts:create`、`posts:publish` | 仅自己 |
| 内容同步 | 公开与私密读取、创建、编辑、发布文章 | 仅自己 |
| 内容管理 | 文章、日常、瞬间的全部现有权限 | 全部 |
| 数据分析 | `analytics:read` | 仅自己 |

- `postRange` 取 `own` 或 `all`，控制文章的私密读取、修改和删除。公开读取由 `posts:read` 控制。其他资源按各自权限授予全站相应操作。
- 归属以创建时的密钥 ID 为准。后台创建和升级前的文章没有归属。编辑、改 slug 和轮换密钥保持归属，删除密钥后新建同名密钥会分配新 ID。
- 文章发布权限 `posts:publish` 需与相应的新建或编辑权限组合。公开新建、编辑已有公开文章、改变可见性都需要发布权限。新文章缺省可见性由发布权限决定，有权限则公开，其他情况私密。删除使用独立的 `posts:delete`，同时删除关联评论。
- 旧密钥由 [0009](../../migrations/0009_token_permissions.sql) 显式授予新建、编辑、发布文章及全部文章范围，后台标注旧版权限。原过期时间和启用状态保持，增加每分钟 60 次限额。可逐个收紧权限并调整限额。新资源和文章读取、删除均需另行授权。

## 接口清单

下表路径均相对于 `/api/v1`。请求带 `Authorization: Bearer <token>`。列表支持 `limit`（默认 20，1–100）和 `offset`（默认 0），返回 `{items, limit, offset}`。详情返回单个对象。写入使用 JSON，文章也支持 Markdown。正文请求上限 1 MiB。

| 方法与路径 | 权限 | 约定 |
| --- | --- | --- |
| GET `/me` | 有效密钥 | 返回当前密钥的名称、ID、识别前缀、权限、范围、限额和生命周期 |
| GET `/posts`、`/posts/{slug}` | `posts:read` 或 `posts:read-private` | 分别授予公开和私密读取，组合后取并集。详情含 Markdown 正文 |
| POST `/posts` | `posts:create` 或 `posts:update` | 按 slug 是否已有记录决定实际所需权限，另检查发布权限。成功返回 `{success:true, slug}` |
| PUT `/posts/{slug}` | `posts:update` | 仅替换已有文章，按路径定位，另检查发布权限 |
| DELETE `/posts/{slug}` | `posts:delete` | 按归属范围删除 |
| GET `/daily`、`/daily/{id}` | `daily:read` | 按创建时间倒序 |
| POST `/daily`、PUT `/daily/{id}`、DELETE `/daily/{id}` | `daily:create`、`daily:update`、`daily:delete` | 分别新建、替换、删除 |
| GET `/moments`、`/moments/{id}` | `moments:read` | 按日期倒序 |
| POST `/moments`、PUT `/moments/{id}`、DELETE `/moments/{id}` | `moments:create`、`moments:update`、`moments:delete` | 分别新建、替换、删除 |
| GET `/comments`、`/comments/{id}` | `comments:read` | 列表可按 `slug` 筛选。仅公开文章评论，省略联系方式 |
| POST `/comments/{id}` | `comments:reply` | 对公开文章下的指定评论以管理员身份回复，传 `{"content":"感谢阅读"}`，最长 500 字符，返回回复 ID |
| DELETE `/comments/{id}` | `comments:delete` | 删除公开文章下的指定评论，关联回复按外键级联 |
| GET `/home` | `home:read` | 首页状态、工具和书架，含后台隐藏项 |
| PUT `/home` | `home:update` | `{section,data}`，section 取 status、tool、book。排序传 `{section:"reorder",target:"tool",ids:[...]}`，target 也可为 book |
| DELETE `/home` | `home:update` | 传 `{section,id}`，section 取 tool 或 book |
| GET `/analytics` | `analytics:read` | 总浏览量及近 30 天逐日浏览量、估算浏览器数，见[统计口径](database.md#访问统计) |

### 写入字段

- 文章正文 `content` 必填。标题最多 300 字符，省略时取代码围栏外首个一级标题，再缺省为 Untitled。摘要 `description` 最长 2000，分类 `category` 支持文本或数组，存储后最长 500。Markdown 兼容 `categories`。封面用 `cover`。可见性建议使用布尔值 `adminOnly`，兼容 `admin_only`。
- POST 的 `slug` 会转换为小写英文、数字、下划线与连字符，最长 200。省略时生成日期加随机短标识，重试会新建。同步任务应提供稳定 slug。更新时省略可见性和日期会保留原值，其他省略字段按新内容重新推导或清空。
- 日常和瞬间使用 `title`、`date`、`content`、`imageUrl`。日常必填正文，瞬间必填图片。POST 可指定唯一 `filename`（1–180 位英文、数字、下划线、连字符加 `.md`），重复返回 409。默认生成唯一文件名。POST、PUT 返回 `{success:true,id}`，后续按这个含扩展名的 ID 操作。
- 日期建议传 `YYYY-MM-DD`，新建缺省取 UTC 当天。图片链接支持 http(s) 和以单个斜杠开头的站内路径，最长 500 字符。首页配置复用后台校验，详细字段见 OpenAPI。

### 响应与计量

成功返回 200。业务错误返回 `{"error":"错误代码"}`，响应使用 `Cache-Control: no-store`。

| HTTP | 含义与处理 |
| --- | --- |
| 400 / 413 | 检查 JSON、Markdown、参数、日期、图片和大小 |
| 401 | 密钥缺失、错误、过期、已暂停、已轮换或已删除 |
| 403 | 操作或资源范围超出授权 |
| 404 / 405 | 目标缺失或不可见、路径或方法不支持 |
| 409 | 标识已占用或并发操作改变了目标，核对后再提交 |
| 429 | 达到当前 UTC 自然分钟的请求上限，按 `Retry-After` 秒数等待 |
| 500 / 503 | 处理失败或服务暂不可用。重试写入前先核对结果 |

密钥通过认证并占用限额后更新最后使用时间。按密钥、UTC 日期、操作、状态码汇总调用，含业务拒绝。写操作另存时间和目标标识，后台展示最近 100 条。聚合与明细保留 30 天，按新汇总项首次写入触发清理。认证失败和限流拦截不计入汇总。调用记录省略授权头、正文、联系方式和 IP。记录写入失败时业务响应保持原结果，服务端记录操作名和状态码。

## 后台管理

`/api/admin/tokens` 使用管理员 Cookie 会话。GET 返回 `{tokens}`，GET 加 `?activity={id}` 读取该密钥的每日汇总和写入明细。POST 创建，PATCH 按 ID 修改，DELETE 传 `{id}` 吊销。

```json
{
  "name": "Writing assistant",
  "scopes": ["posts:read", "posts:create", "posts:update"],
  "postRange": "own",
  "expiresInDays": 90,
  "rateLimit": 60
}
```

名称去除首尾空白后 1–80 字符，至少一项有效权限。范围默认 own。创建时有效期默认 90 天，支持 1–3650 天，显式 0 或 null 表示永久。每分钟 1–600 次，默认 60。修改时省略字段保持原值。暂停和恢复传 `{id,isActive}`，轮换传 `{id,rotate:true}`，旧密钥随即失效。明文仅在创建和轮换响应中出现一次。密钥由 `typos_` 加 32 个随机字节的十六进制表示组成，数据库保存 SHA-256 摘要和识别前缀。

## 公开检索和访问汇总

| 路径 | 输入与权限 | 结果 |
| --- | --- | --- |
| GET `/api/posts/search` | 公开，`q` 去空白后长度 1–160 | 公开正文包含字面查询串的 slug 数组 |
| POST `/api/visits` | 前台同源 JSON 请求 | 按北京时间汇总访问，相册请求另返回累计浏览 |
| GET `/api/visits` | 管理员会话 | 与 `GET /api/v1/analytics` 共用统计服务 |

公开评论沿用 `/api/comments`。管理端、前台和密钥 API 分别校验权限。
