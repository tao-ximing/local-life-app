# Changelog

只记三类改动：**数据格式变了**、**行为变了**、**某个决定被推翻了**。普通重构和小修看 git log。
改了数据格式或行为，要在同一个 commit 里同步更新本文件和 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)。

## v0.2 — 2026-11-28

### 行为变化

- **热量估算改走本机 agy CLI，不再直接调 Gemini API**：不需要 `GEMINI_API_KEY` 了（之前 `.env.local` 里没配 key，估算实际用不了）。用 Gemini 订阅额度。调用走 `lib/server/agy.ts`（agy-plugin-cc 的 TS 客户端副本）：精简 agent，不带 agy 写代码用的系统提示词和工具；每次都是新对话。
- 模型池默认改为 agy 的 `gemini-3.8-flash-low` → `gemini-4-neon-low`；每个模型超时从 8 秒改为 20 秒（浏览器端 45 秒不变）。一次估算从约 1 秒变成 6–7 秒（2026-11-28 实测）。
- 饮食估算的错误提示：去掉"没有配置 Gemini API key"，改为"服务器上找不到 agy"；超时提示同时认 agy 的超时。
- 隐私：发出去的内容不变（饮食：餐单、备注、年龄、身高、体重；健身：动作名称和参数），但 agy 会在本机 `~/.gemini/antigravity-cli/` 保存每次对话。

### 数据格式

- 环境变量：去掉 `GEMINI_API_KEY`、`GOOGLE_API_KEY`（`lib/env.ts` 不再读取）。`GEMINI_MODEL` / `GEMINI_MODELS` 现在填 agy 的模型名；`GEMINI_TIMEOUT_MS` 默认 20000。新增可选的 `AGY_BIN`（agy 路径，默认 PATH → `~/.local/bin/agy`），由 `lib/server/agy.ts` 直接读，没有进 `lib/env.ts`。
- 本机新增 `~/.cache/agy-api/<哈希>/.agents/agents/raw/agent.md`（自动生成，权限 600）。
- 数据库和 API 形状都没变。

### 决策记录

- **用 agy，不用 Gemini API key**：用户统一用 agy 的订阅额度；改用 agy 的做法从 auto job 项目抽成通用插件 agy-plugin-cc，这里用它的 TS 客户端副本（复制进仓库，不引用仓库外的文件：插件升级或挪位置不会让估算悄悄失效）。代价是慢（6–7 秒）。
- **同一模型不重答，失败直接换下一个模型**（`retries: 0`）：两个模型各 20 秒，最坏情况也在浏览器的 45 秒之内。
- **system 用固定的一句"只回 JSON"，任务说明仍在 prompt 里**：两个估算的 prompt 原样保留，只换了调用方式，估算口径不变。

### 验证（2026-11-28）

- `npx tsc --noEmit`、`npm run lint` 通过。
- 把 `lib/server/ai.ts` + `agy.ts` 单独编译后真调 agy（没有经过网页登录）：饮食 prompt → `{low:1050, high:1550, likely:1280, summary}` 通过 zod 校验，6.3 秒；健身公式 prompt → 1 条公式通过校验，6.5 秒；`AGY_BIN` 指向不存在的路径时报"找不到 agy"，两个模型都试过。
- **没有做**：网页端到端点"估算"按钮（要用真实账号登录）；`npm run build` 和重启 `sprout-life` 服务（正在运行的服务还是旧代码，要重新构建并重启才生效）。

## v0.1 — 2026-11-28

### 行为变化

- **记录照片自动压缩**：日记、饮食、健身上传的照片在服务端用 sharp 处理：长边 ≤ 2048、JPEG 质量 82、去掉 EXIF（含 GPS），只保存压缩结果，原图不保留。HEIC、GIF 和压完不更小的照片原样保存。文件库不压缩。实测 24 张手机原图 88.7 MB → 9.1 MB。

### 数据格式

- `entry` 照片的 `stored_name` 扩展名、`mime_type`、`original_name` 的扩展名都随压缩变为 `.jpg` / `image/jpeg`；`file_size` 记的是压缩后的大小。上传配额按压缩前的大小预检。
- 新增直接依赖 `sharp`（固定 0.34.5，原本就作为 Next 的依赖装着）。

### 决策记录

- **在服务端压缩，不在浏览器里压**：服务端一处规则，旧数据导入能复用；浏览器 canvas 对 HEIC 和 EXIF 方向的支持不一致。代价是 25 MB 的原图仍要传到服务器一次（tailnet 内，可接受）。
- **旧 Windows 数据（2026-04-26 导出）已导入**：照片按同样规则压缩。已删除功能的数据没有丢：植物日志（1 条）追加到当天日记正文，标"种植记录（旧版植物页迁移）"；那天的植物照片改归当天日记；按天待办（1 条）转为长期待办。

## v0 — 2026-11-28（基线）

项目从旧 Windows 机器迁到这台 Linux 主机，经三轮 Codex（gpt-6.2-sol, high）审查修复后，以此状态为基线。当时的数据流见 `docs/ARCHITECTURE.md`。

### 相对迁移前（旧 Windows 版）的行为变化

- **鉴权**：会话从"HMAC 签名的自包含 cookie"改为存库的随机 token（`auth_sessions`）。退出登录后会话立即作废；改了账号或密码，旧会话全部删除，之后改回原密码也不会恢复。所有路径（包括带 `.png` 这类后缀的 API 路径）都要登录；旧版 proxy 按扩展名放行，导致 `/api/todo/x.png` 不用登录就能读写待办。
- **登录回跳**：`next` 参数只允许应用内页面路径。
- **上传**：
  - 单文件和单次请求都 ≤ 25 MB；一批最多 20 个文件，浏览器先整批检查再逐个上传；总量上限 20 GB；整批检查不通过时一个文件都不写。
  - 只有文件头签名与声明类型相符的才内联展示，其余一律作为下载返回；带 nosniff 和 CSP sandbox。
  - 删除先把文件移到 `.trash/`，数据库提交后再真正删除。
- **"这天有记录"**：日历圆点、聚合页、导出统一用同一个定义（`ENTRY_KINDS_SQL`）。只上传了照片的日期也算有记录、也会导出；只写了空表单不算。月历上相邻月份补进来的日期也会标圆点。
- **日期**："今天"统一按 Australia/Melbourne 计算；周期按日历天数算（旧版跨夏令时会算错一天）；有效年份 1900–2299。
- **待办**：新条目用 UUID；保存带版本号，两台设备冲突时返回 409，本地草稿保留，不会互相覆盖。
- **周期**：日历和"我的"页用同一个周期锚点（最近一次真实经期）；经期新增和编辑的校验一致（1–15 天），经期天数必须小于周期天数。
- **天气**：城市、坐标、时区统一在 `lib/app-location.json`；请求失败时显示"最近天气"并标出日期，不再冒充今天；请求有超时。界面文案改为"每天第一次打开日历时更新"（Linux 上没有 6 点的定时任务）。
- **热量估算**：Gemini 的回复先经 schema 校验，不合格就换下一个模型；健身估算只发送动作参数，不再发送生日、备注、照片路径或 URL；估算入口写明会发送哪些数据；估算期间表单有改动，结果就丢弃，估算中不能保存。
- **个人资料**：去掉"城市"字段（之前不影响任何东西）；身高须为整数 50–250 cm，体重 20–300 kg、最多一位小数。

### 数据格式（数据库）

- 新增表：`schema_migrations`、`auth_sessions`、`auth_state`、`global_todo_state`；新增索引 `uploaded_files_entry_idx`。
- `schema.sql` 只保留幂等 DDL；会改数据的操作移到 `db/migrations/`，按 `REQUIRED_MIGRATIONS` 清单每个只执行一次：
  - `001` 给缺失或非法的 `fitness_exercises.exercise_type` 补上分类，然后设默认值和 NOT NULL
  - `002` 把 `uploaded_files.relative_path` 规范为 `uploads/<stored_name>`（旧 Windows 记录用的是反斜杠）
  - `003` 把待办里非 UUID 形状的 id 换成新的 UUID
  - `004` 给 `profiles` 加身高、体重范围的 CHECK 约束（NOT VALID）
- `profiles.city` 列保留，但应用不再读写。
- API 形状：`GET /api/todo` 返回 `{todos, version}`；`PUT /api/todo` 需要 `baseVersion`；`DailyRecordDetail` 新增 `mediaCounts`；导出的记录也带 `mediaCounts`。

### 决策记录（为什么选 A 不选 B）

- **本机 PostgreSQL，不用 Docker**：Linux 上直接 `apt install postgresql`，交给 systemd 管理，比再套一层容器省资源。连接走 Unix socket + peer 认证，`.env.local` 里不需要数据库密码。
- **127.0.0.1 + `tailscale serve`，不绑 0.0.0.0**：和本机其他常驻服务用同一套做法；只在 tailnet 内可见，用 HTTPS，证书由 Tailscale 管理。
- **systemd 用户服务，不用 PM2**：PM2 和 PowerShell 脚本是 Windows 时期的东西，已删除；单元文件放在仓库 `deploy/sprout-life.service`。
- **鉴权放在 proxy 一层，路由里不重复做**：旧版的漏洞就出在"proxy 按扩展名豁免 + 路由自己不鉴权"。现在 proxy 的匹配规则只排除 `_next` 构建产物。
- **上传逐个发请求，不整批一次发**：proxy 会在鉴权前缓冲请求体；整批一次发需要把上限提到 110 MB，未登录的请求也能占这么多内存。逐个发时上限只要 26 MB。
- **天气地点写死在配置文件，不跟个人资料的城市走**：只在墨尔本用；城市名和坐标分开配置时，曾出现"标签写着悉尼、数据其实是墨尔本"的问题。
- **迁移清单写在代码里**：只靠扫描目录的话，部署时漏了文件也会报"就绪"。

### 试过但走不通的路

- `docker` 里的 PostgreSQL：能用，但对单机 Linux 来说多余；已删除容器和卷，改用本机服务。
- 在 Claude 应用内的终端里执行 `sudo`：应用的进程带有 "no new privileges" 标记，需要 root 的步骤必须在系统终端里执行。
- 在 Codex CLI 0.154.0 上用 `gpt-6.2-sol`：账号目录里没有这个模型；升级到 0.172.0 后可以用。
- 把 `WEATHER_CITY` / `WEATHER_TIMEZONE` 放在环境变量里：只改城市名不改坐标，结果天气标签错了；已移除这两个变量。
- 在 `schema.sql` 里每次启动都跑数据修正：每次重启都会把计时类无氧动作（如平板支撑）改成有氧，还会按文本删除"示例"饮食记录。已改为一次性迁移。
