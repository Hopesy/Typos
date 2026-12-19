# 数据库、迁移与恢复边界

## 支持范围

统一业务接口定义在 `src/lib/database.ts`，使用 SQLite/D1 兼容 SQL 和绑定参数，不提供 PostgreSQL、Neon、Supabase 或 Better-SQLite3 适配。

| 场景 | 配置 / 行为 |
| --- | --- |
| Cloudflare 生产 | `wrangler.jsonc` 的 `DB` binding 优先，无需 `DATABASE_URL` |
| Next 开发 | `NODE_ENV=development` 时不选 D1 binding，使用下面的 libSQL 路径 |
| 本地默认 | 无 `DATABASE_URL` 时打开/创建 `./data/typos.db`；需要先迁移 |
| 显式文件 | `file:`、标准 `file://` 或以 `.db` 结尾的路径 |
| Turso/libSQL | `DATABASE_URL=libsql://...` 且提供 `TURSO_AUTH_TOKEN`；Node libSQL 路径 |

连接、查询失败通常向上抛出；代码仍对少数缺列/缺表场景做兼容处理，见下文。`content/` 不作为运行时故障回退。

## 主要数据

- `posts`：slug 主键、标题、发布日期 `date`、摘要、分类、封面、Markdown、创建/修改时间、渲染缓存及 `admin_only`。
- `daily`：独立 filename、日期、标题、图片和正文；每条碎片独立成行。
- `moments`：filename 主键、标题、日期、图片和说明。
- `comments`：文章 slug、昵称、联系方式、正文、父评论、管理员标记；仅父评论有外键约束，文章关联由应用维护。
- `rate_limits`：评论 IP 与最近时间；`admin_login_attempts`：登录失败窗口/封禁时间。
- `api_tokens` 保存摘要、识别前缀、生命周期、权限数组、文章范围、旧版标记和分钟计数。文章用 `creator_token_id` 保存创建来源，轮换密钥和改 slug 保持此 ID。
- `api_usage` 按密钥、UTC 日期、操作和状态码汇总，`api_events` 保留最近 30 天的写入记录。删除密钥时保留历史标识，过期记录随新汇总项清理。详见[计量规则](api.md#响应与计量)。
- `site_settings`、`home_tools`、`home_books`：首页状态词/地点配置、展示工具列表与阅读书架（含排序与显隐）。
- `visit_stats` 每个北京时间自然日一行，保存页面浏览量、估算访问浏览器数及相册浏览量。
- `typos_migrations`：本地/Turso 迁移记录；D1 迁移由 Wrangler 管理，不等同此表。

公开评论不返回 contact；联系方式仅供后台和配置的通知路径使用。参见 [API 契约](api.md)。

## 当前迁移

| 文件 | 作用 / 注意 |
| --- | --- |
| `0001_init.sql` | 基础表（已含 api_tokens）及欢迎文章 |
| `0002_render_cache.sql` | HTML、TOC、正文哈希缓存列 |
| `0003_daily_fragments.sql` | 历史决策：清空旧按天合并的 daily 数据，无结构变更 |
| `0004_admin_login_attempts.sql` | 登录失败限流表 |
| `0005_posts_updated_at_index.sql` | 文章修改时间稳定排序索引 |
| `0006_posts_admin_only.sql` | 后台可见标记及公开列表组合索引 |
| `0007_home_manage.sql` | 首页状态配置（`site_settings`）、工具（`home_tools`，幂等初始化现有 4 项）与阅读书架（`home_books`） |
| `0008_visit_stats.sql` | 幂等创建每日汇总表，已有内容保持原样 |
| `0009_token_permissions.sql` | 在原表扩展权限、限流和创建来源，回填旧密钥文章写入和发布权限，创建使用统计表、写入记录表与删除文章时清理评论的触发器 |

1.3.0 的应用依赖 0009。升级前先备份并核对迁移记录。迁移保留内容及原密钥摘要，既有文章的创建来源留空。触发器仅在此后删除文章时清理同 slug 评论。恢复旧版前先暂停新增密钥的使用，隔离外部发文入口并核对凭据。旧应用沿用统一发文授权，直接回退应用会丢失细粒度限制。需要整体回退时使用迁移前备份，在隔离库先核对新增内容和密钥变动。

### 本地 / Turso

```bash
npm run db:migrate
```

`scripts/migrate.js` 按文件名排序执行；每个文件及其迁移登记在同一 libSQL write batch 中完成，重复运行跳过已登记文件。

如果迁移历史为空但已存在 posts：登记基础迁移；检查实际缓存列后决定登记或执行 `0002`；保守登记 `0003`，避免再次清空已有 daily。这个保护属于本地/Turso runner，不能假设 Wrangler D1 也使用它。

脚本直接读取进程环境，不自动加载 `.env.local`。Turso 可在 PowerShell 中明确设置后执行：

```powershell
$env:DATABASE_URL = "libsql://your-db.turso.io"
$env:TURSO_AUTH_TOKEN = "your-token"
npm run db:migrate
```

### Cloudflare D1

```bash
npm run db:migrations:apply:local
# 以下写入远端数据库，仅在确认目标及备份后由授权发布流程执行：
npm run db:migrations:apply
```

生产 `deploy:worker` 会先执行远端迁移，再发布应用。不要为排查绑定错误重建现有生产库。

### 新增迁移规则

- 当前编号到 `0009`，后续迁移使用下一个未占用编号，保留已部署 migration 的语义。
- 使用 SQLite/D1 兼容语法，分别验证 libSQL 与 Wrangler 本地 D1，不套用 PostgreSQL 事务假设。
- 在临时库验证：新库、历史库、第二次运行、失败恢复和业务数据保留。
- SQL 含 `DELETE`、DROP 或重建表时，明确数据去向、备份和回退步骤。
- 真实生产库执行任何迁移前核对 Wrangler 迁移记录，特别是具有清空语义的 `0003`。

## 业务不变量

- `date` 表示发布日期，默认编辑保留；修改时间写入 `updated_at`。
- 文章列表按 `updated_at DESC, created_at DESC, slug DESC` 排序。
- 后台新建 slug 冲突应拒绝；API 显式 slug 是幂等更新入口。
- 改 slug 时先迁移评论，再删除旧文章。改名仍为多步写入，删除文章及其关联评论在同一条语句中完成。
- `admin_only` 用于公开列表、详情、slug 列表、活动统计和评论入口过滤。当前缺列回退会跳过此限制，属于待收紧的兼容边界。

## 备份与排错

Git 不包含 D1 内容；Markdown 导出也不等于包含评论、关系和全部元数据的数据库备份。后续恢复演练需在隔离库完成，不能把“能下载文件”当作“能恢复网站”。

- 本地打不开：核对实际文件路径、父目录可写性和迁移状态。
- Turso 连接失败：核对 URL 协议、进程环境和 token；不要在日志打印 token。
- D1 binding 缺失：核对 `DB` 名称、目标环境和数据库 ID，先查配置/日志，不盲目执行远端写入。

相关实现：`src/lib/database.ts`、`src/lib/admin-content.ts`、`scripts/migrate.js`、`src/lib/migration-runner.test.ts`。后续任务见[主计划](../exec-plans/active/2026-11-13-project-hardening.md)。

参考：[D1](https://developers.cloudflare.com/d1/)、[Turso](https://docs.turso.tech/)、[libSQL 客户端](https://github.com/tursodatabase/libsql-client-ts)。

## 访问统计

前台路径首次可见时由 `VisitTracker` 发起同源 JSON 请求，根导航保持挂载时按路径切换重新计数。搜索条件、布局、页内锚点和后台操作均跳过。浏览器发送 DNT 开关为 1 时跳过。每次成功计数执行一条原子 UPSERT，相册另读累计值。表中只保留日期和三项汇总。统计从表可用时开始累积，旧的浏览器本地相册次数留在原处。

服务器按 UTC+8 判定日期。浏览器只在 localStorage 写入上次成功计数的日期，据此估算每日首次访问。清除存储、多标签并发或禁用存储可能重复计数，拦截请求或离线可能漏计。每日汇总保留在站点数据库，后台只展示合计及最近 7 / 30 天趋势。表缺失或访问失败时，后台保留内容统计并提示访问统计暂不可用。
