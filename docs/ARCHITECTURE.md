# Sprout Life 架构

基线 v0（2026-11-28），当前对应 CHANGELOG 的 v0.6。本文只写数据流和边界：有哪些阶段、每段输入输出什么格式、谁调用谁。改了数据格式或行为，要在同一个 commit 里同步更新本文和 [CHANGELOG.md](../CHANGELOG.md)。

## 全景

```
手机浏览器 ──HTTPS──▶ tailscale serve (:8780, 仅 tailnet)
                         │  HTTP
                         ▼
                 127.0.0.1:8780  next start（systemd 用户服务 sprout-life）
                         │
        ┌────────────────┼──────────────────────────┐
        ▼                ▼                          ▼
   proxy.ts         页面 (RSC)                  /api/* 路由
  （每个请求）     app/(protected)/*            app/api/*
        │                │                          │
        └───────┬────────┴──────────┬───────────────┘
                ▼                   ▼
        lib/server/queries.ts   lib/server/uploads.ts ─▶ uploads/（磁盘）
        lib/server/session.ts   lib/server/weather.ts ─▶ Open-Meteo
                │               lib/server/ai.ts      ─▶ lib/server/agy.ts ─子进程─▶ agy CLI ─▶ Google Gemini
                ▼
        lib/server/db.ts（pg 连接池）──Unix socket/peer──▶ 本机 PostgreSQL「sprout」
```

只有三类外部出口：Open-Meteo（天气）、Gemini（热量估算，经本机的 agy CLI，用 Gemini 订阅额度，不需要 API key）、PostgreSQL（本机）。浏览器只跟本应用打交道。

## 阶段与边界

### 1. 进程启动

`instrumentation.ts`（Next 在进程启动时调用一次）：

1. `ensureDatabase()` → `db/migrate.mjs`：取 advisory lock → 执行 `db/schema.sql`（只有幂等 DDL + 空表时种子）→ 核对 `db/migrations/` 与代码里的 `REQUIRED_MIGRATIONS` 完全一致（缺文件或多出未登记文件都直接报错）→ 依序执行未登记的迁移，每个迁移一个事务，写入 `schema_migrations`。
2. `syncCredentialEpoch()`：把 `.env.local` 当前账号密码的指纹和 `auth_state` 比较，不同就删除全部 `auth_sessions`。

数据库暂时不可用时只记日志，第一次请求时会重试这两步。`npm run db:init` 走的是同一个 `migrate()`。

**规则**：`schema.sql` 里不准出现修改已有数据的 UPDATE/DELETE；数据修改一律写成新的迁移文件，并加进 `REQUIRED_MIGRATIONS`。

### 2. 鉴权（proxy.ts，所有请求都经过）

- 除 Next 构建产物 `_next/static`、`_next/image` 外，所有路径都要经过 proxy。不按扩展名豁免任何路径。
- 公开路径：`/login`、`/api/login`、`/favicon.ico`，以及主屏幕应用用的 `/manifest.webmanifest` 和三个图标（不含个人数据，iOS 添加到主屏幕时可能不带 cookie 去取）。它们不依赖数据库；`/login` 查会话失败时按"未登录"处理。
- 其他路径：读 cookie `sprout.sid`（32 字节随机数，base64url 编码），交给 `getSession()` 判断：格式不对直接视为未登录；格式对就用 token 的 sha256 查 `auth_sessions`，要求未过期、用户名一致、凭据指纹一致。
  - 有效 → 放行；无会话 → API 返回 401，页面 307 跳到 `/login?next=<原路径>`；数据库异常 → 503。
- 登录：`POST /api/login {username, password}` → 常量时间比较 → 插入 `auth_sessions`（14 天）→ 设置 httpOnly、SameSite=Lax 的 cookie；经 HTTPS 访问时加 Secure。
- 退出：`POST /api/logout` 删除这条会话记录，并清掉 cookie。
- 登录后的回跳地址由 `safeNextPath()` 过滤，只允许应用内页面路径，其余一律回到 `/calendar`。
- proxy 会缓冲请求体，上限 26 MB（`proxyClientMaxBodySize`），正好容纳一次单文件上传。

路由处理函数里不再做鉴权，鉴权只在 proxy 这一层。

### 3. 日期与"今天"

- 日期在各处一律用 `yyyy-MM-dd` 字符串（日期键）传递：URL、API、数据库 `DATE` 列，以及 `lib/types.ts` 中的所有字段。
- 服务端和客户端判断"今天"都用 `todayKey()`，按 `lib/app-location.json` 的时区（Australia/Melbourne）计算，与主机或设备的时区无关。
- 日期差按日历天数计算（日期键转成 UTC 日序号相减），所以跨夏令时也不会差一天。
- 有效范围：日期 1900–2299 年；月份 1901–2298 年。月份比日期各收窄一年，保证任何月份网格首尾补进来的日期仍然有效。

### 4. 按天记录：日记 / 饮食 / 健身

```
页面 /diary|diet|fitness/[date]   ──GET──▶  /api/<type>/[date]  ──▶ get<Type>()
表单提交 PUT JSON                 ──────▶  /api/<type>/[date]  ──▶ save<Type>()
```

- 写入：一个事务内先 upsert 父行 `daily_records(record_date)`，再 upsert 子表。健身还会在同一事务里先删后插 `fitness_exercises`。
- `daily_records` 只是外键父表，不表示"这天有记录"。
- **"这天有记录"只有一个定义**，即 `queries.ts` 里的 `ENTRY_KINDS_SQL`，按 `(record_date, kind, source)` 输出：
  - `source = content`：日记标题、正文、心情任一含非空白字符，或标签是非空数组；饮食五个字段任一非空白；健身总结或备注非空白，或至少有一个动作。
  - `source = media`：这一天在该类型下有照片。
- 用到这个定义的地方：
  - 月历圆点：查询覆盖整个 6 周网格，包括上下月补进来的日期。
  - 当日聚合页 `getDailyRecord`：在一个 REPEATABLE READ 快照内读取；没有内容的类型返回 `null`，另附 `mediaCounts`。
  - 导出：在同一个快照里先选日期、再读数据。按勾选的类型过滤内容和照片计数；只有照片的日期也会导出。

### 5. 热量估算

```
表单 ──POST {当前表单内容}──▶ /api/diet|fitness/[date]/estimate ──▶ 返回估算结果
（不写库；用户点保存时，结果随表单一起 PUT 存进去）
```

- 饮食：把餐单、备注和年龄、身高、体重发给 Gemini。回复经 zod 校验后裁成合理区间，返回 `{low, high, summary, method:"ai"}`。
- 健身：每个动作先找公式，顺序是：`fitness_calorie_formulas` 缓存 → 内置预设 → 都没有时只把这些动作的名称和组数、次数、时长等参数发给 Gemini 查 MET 公式（回复经 zod 校验后写入缓存）→ 仍没有就用通用兜底公式。
  - 热量 = MET × 体重（kg）× 小时，上下各浮动 12%。体重取资料里 20–300 kg 范围内的值，否则按 55 kg。
- `runGeminiJson(prompt, schema)`（`lib/server/ai.ts`）按模型池依次尝试，返回第一个符合 schema 的结果；某个模型失败、没交出合格结果就换下一个（`retries: 0`，应用不再追问；agy 在一次调用内部可能让模型重答）。
  - zod schema 用 `z.toJSONSchema(schema, { io: "output" })` 转成 JSON Schema，交给 agy 的 `--json-schema` 校验；结果取 agy 的 `structured_output`，再过一遍 zod。`io: "output"` 让有默认值的字段也必填（可以是 null），并禁止多余字段，所以 prompt 里列的字段要和 zod schema 一致。
  - 调用走 `lib/server/agy.ts`（agy-plugin-cc 的 TS 客户端副本，源头 `~/agy-plugin-cc/plugins/agy/skills/agy-api/agy_api.ts`，**不要只在这里改**）：子进程运行 `agy`，用精简 agent（不带 agy 写代码用的系统提示词，只放行交结果用的 `finish` 工具），system 是固定的一句"只回一个 JSON"，prompt 从 stdin 传；每次调用都是新对话；带 `--project local-life-app`（只用来在 agy 历史里归类）。
  - agy 路径：`AGY_BIN` → PATH → `~/.local/bin/agy`（systemd 服务的 PATH 里没有 `~/.local/bin`，靠最后这个兜底）。agy 要在这台机器上装好并登录。
  - 模型池默认 `gemini-3.8-flash-low`、`gemini-4-neon-low`（agy 的模型名，`agy models` 列出；可用 `GEMINI_MODELS` / `GEMINI_MODEL` 改）。每个模型超时默认 20 秒（`GEMINI_TIMEOUT_MS`），不含 agy 启动和退出的约 3–4 秒；两个模型都超时的话预计约 47 秒（推算，没有实测），会超过浏览器的 45 秒超时。
  - 实测（2026-11-30，带 schema，都是 1 轮）：`gemini-3.8-flash-low` 饮食 7.0 秒、健身 19.6 秒和 11.6 秒；`gemini-4-neon-low` 饮食 12.5 秒、健身 11.6 秒。
  - agy 超时后仍报 `SUCCESS`，但 result 里有 `finished_reason: "print_timeout"`；客户端据此报"超时（Ns）"，`runGeminiJson` 换下一个模型。
  - 自动生成的 agent 放在 `~/.cache/agy-api/<哈希>/`；agy 自己会在本机 `~/.gemini/antigravity-cli/` 保存每次对话（包括发出去的餐单和身体数据）。
- 客户端会记录表单的修订号：估算期间表单有改动，返回的结果就丢弃；估算进行中不能保存。
- 照片、文件路径和 URL 都不会发给 Gemini。
- 估算失败时饮食页的提示：找不到 agy、超时、其他失败三种（`buildDietEstimateErrorMessage`）。

### 6. 上传与文件

```
浏览器 findBatchProblem(整批) ──逐个文件 POST multipart──▶ /api/files 或 /api/media/[type]/[date]
                                                         ──▶ readUploadForm ──▶ persistUploads
GET /api/files/[id] ──▶ buildFileResponse（流式返回）     DELETE /api/files/[id] ──▶ deleteStoredUpload
```

- 限制：单个文件 ≤ 25 MB，一次请求 ≤ 25 MB；一批最多 20 个文件，由浏览器整批预检；总存储上限 20 GB（超出返回 413）。`entry`（随某天记录上传的照片）只接受 JPEG/PNG/WebP/GIF/HEIC/HEIF/AVIF。
- 压缩（只针对 `entry` 照片）：写盘前经 `lib/server/photo-compression.mjs` 的 `compressPhoto()`：按 EXIF 转正 → 缩到长边 ≤ 2048 → JPEG（质量 82）→ 丢弃全部元数据（含 GPS）。存的是压缩后的字节，`mime_type` 变为 `image/jpeg`、扩展名 `.jpg`、`file_size` 为压缩后大小，原图不保留。解不了码（HEIC）、动图（GIF）或压完不更小时原样保存。文件库（`files`）永远存原件。旧数据导入也调用同一个函数。
- 写入：先把整个请求里的文件逐个写到 `uploads/<uuid><扩展名>`，再在一个事务里插入 `uploaded_files`；任何一步失败，就删掉本次已写的文件。
- 上传目录默认是项目下的 `uploads/`，可用环境变量 `UPLOAD_DIR` 改到别处（隔离测试实例用）。
- 定位：文件只按 `stored_name` 找，必须是"UUID + 可选扩展名"的形式，而且 realpath 必须落在 `uploads/` 里面。`relative_path` 只是留作记录的字段。
- 下载：文件头签名与声明的 MIME 一致（图片、MP4、MP3、PDF）才内联展示，其余一律 `attachment` + `application/octet-stream`。所有响应都带 `nosniff`；除内联 PDF 外都带 CSP sandbox。
- 删除：先把文件 rename 到 `uploads/.trash/`，再删数据库行；删行失败就把文件挪回去；提交成功后才真正删掉 `.trash` 里的文件。
- 数据形状：`bucket = 'files'` 是文件库里的文件；`bucket = 'entry'` 是某天某类记录的照片，带 `record_date` 和 `entry_type`。

### 7. 长期待办（乐观并发）

- `GET /api/todo` → `{todos, version}`：一条 SQL 读出，两者来自同一个快照。
- `PUT /api/todo {baseVersion, items:[{id(UUID 形状), title, details, completed}]}`：锁住 `global_todo_state` 那一行，比较版本号。相同就整表替换并 `version+1`，返回 `{version}`；不同就返回 409，附带服务器上的 `{todos, version}`。
- 页面自动保存（见第 10 节 `useAutosave`），只发送有内容的条目；一次只有一个保存在途，每次用上一次返回的 `version` 作为 `baseVersion`。
- 新条目的 id 由客户端生成 UUID。收到 409 时停止自动保存，本地草稿保留在页面上，由用户决定是否载入服务器版本。
- 已完成的条目显示在底部可折叠的"已完成"区，只读；取消勾选回到上面的列表。

### 8. 周期

- 有效设置 = `cycle_settings`，但把锚点换成最近一条真实经期记录（`period_logs`）的开始日期；"今天"页、月历和"我的"页都通过 `getEffectiveCycleSettings()` 拿这个值。
- 经期在"今天"页按天标记：`POST /api/period-days {date, on}` → `setPeriodDay()`。一个事务内锁表，`period_logs` 始终是互不相邻的区间：标记的日子挨着已有区间就延长它（正好连起两段就合并），取消标记就缩短或从中间拆成两段；结果超过 15 天返回 409 `{code: "too_long"}`。"我的 → 周期"里的区间列表仍用原来的 `/api/period-logs` 做修改、删除和补录整段。所有写入（含补录和修改）之后都会把重叠或相邻的区间合并成一段（`normalizePeriodLogs`），合并后超过 15 天就整体回滚并返回 409 `{code: "too_long"}`。
- 校验统一在 `lib/validation.ts`：经期 1–15 天；经期天数 < 周期天数；身高 50–250 cm（整数）；体重 20–300 kg（最多一位小数）。数据库里也有对应的 CHECK 约束（NOT VALID：已有的旧数据不回溯检查）。

### 9. 天气

- 地点：`weather_location`（单行，名称 + 保留两位小数的坐标，约 1 公里）。没选过时用 `lib/app-location.json` 的默认地点（墨尔本市中心）。"我的 → 天气位置"可以"使用当前位置"（浏览器定位一次，四舍五入后 `PUT /api/weather/location` 保存）或搜索地点（`GET /api/weather/search?q=` 由服务器转发 Open-Meteo 地理编码，结果按离当前地点的远近排序）。
- "今天"页调用 `getWeatherForToday()`：最近一份快照是今天、同一坐标、且 15 分钟内取的就直接用；否则同时请求 Open-Meteo 的 ECMWF、GFS、ICON 三个模型（各自的当前温度、天气代码、云量 + 当天最高最低和平均云量，`timezone=auto`，超时 5 秒），用 `combineModels()` 合成一份（温度取平均；多数模型是雨雪雾雷暴时取代码中位数，否则按平均云量定天空），按日期写入 `weather_snapshots`；部分模型失败时用剩下的；请求失败时返回同一坐标的上一份快照（页面标出它的日期），没有就不显示天气。
- 显示：快照只存中文天气文字。`localizeWeatherSummary()` 按界面语言换成中文或英文，`weatherKind()` 反查天气代码选插画（`components/weather-art.tsx`，纯 SVG + CSS 动画）。只有"今天"页的当天显示天气。
- 对外发送的只有：坐标（约 1 公里）发给 Open-Meteo 查天气；搜索框里的文字发给 Open-Meteo 地理编码。
- 服务器进程启动时把 Node 连接每个地址的尝试时间调到 2 秒（`instrumentation.ts`）：Open-Meteo 部分服务器往返超过默认的 250 毫秒，而这台机器没有可用的 IPv6，默认设置下请求会全部超时。

### 10. 界面外壳

- 页面结构：三个标签页"今天"（`/today`，其他日期是 `/day/<日期>`）、"待办"（`/todo`）、"我的"（`/mine`）。"今天"页 = 一周日期条 + 当天经期开关 + 日记／饮食／健身卡片，点卡片进全屏编辑页（`/diary|diet|fitness/<日期>`），返回回到那一天。点月份标题进月历（`/calendar?month=&from=`），点日期回到那一天。旧地址 `/daily-record/<日期>`、`/mine/profile` 和不带参数的 `/calendar`（老的主屏幕图标还从这里启动）只做重定向。登录后默认进 `/today`，主屏幕应用也从 `/today` 启动。
- `app/(protected)/layout.tsx` 鉴权后交给 `AppFrame`（`components/bottom-nav.tsx`）：只有三个标签页（含 `/day/*`）显示底部标签栏。
- 保存：没有保存按钮。表单用 `lib/use-autosave.ts`，内容停止变化约 0.7 秒后保存：
  - 同一个资源（如 `/api/diary/<日期>`）在整个标签页里只有一条保存队列，所以先后打开、关闭同一个编辑页时，保存也严格按先后顺序；队列只保留最新一份还没发出的内容。在应用内离开编辑页时，没存的改动交给这条队列，用普通请求继续发；真正关闭或刷新页面时再尽量用 `keepalive` 发一次（超过 60 KB 不发）。
  - 日记、饮食、健身还把没存上的内容放在浏览器本地（localStorage）作草稿，存成功后删掉；下次打开同一页时如果草稿和服务器不同，就恢复草稿并接着保存。待办（有版本号）、资料和周期参数不用草稿。
  - 每次保存成功都会在页面上发一个 `sprout:saved` 事件，"今天"页收到就刷新，所以从编辑页返回后卡片不会是旧的。
  - 表单校验不通过（如资料里的身高超范围）时不发送。顶栏显示"保存中／已保存／没保存上 · 重试"；关闭页面前还有没存完的改动会提示。照片、文件、经期开关这类操作仍是点了立即生效。
- 浏览器端的写请求都走 `lib/safe-fetch.ts`：网络失败变成 503 响应，走各表单已有的错误提示。
- 颜色、字体等设计变量只在 `app/globals.css` 定义（浅色 + `prefers-color-scheme: dark`），组件里只用这些变量生成的 Tailwind 类（`bg-paper`、`text-ink-2`、`bg-period-soft` 等）。元素默认样式放在 `@layer base` 里，否则会盖过 Tailwind 工具类。
- 共用的界面零件在 `components/ui.tsx`（按钮样式、顶栏、底部弹层、自增高文本框、带单位输入框）。

## 已接受的取舍

- 上传用 `formData()` 一次性读进内存，没有流式解析。单次请求不超过 25 MB，可以接受。没有 `Content-Length` 的截断请求会返回 400，而不是 413。
- 内联 PDF 不加 CSP sandbox，因为浏览器自带的 PDF 查看器在 sandbox 下无法工作。
- 上传请求不是幂等的：网络中断时，正在上传的那个文件结果不确定，界面会刷新列表让用户确认。
- 单用户：账号密码写在 `.env.local` 里，没有用户表。
