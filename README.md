# Sprout Life

一个本地运行、单人使用、适合手机访问的生活记录 Web App。  
技术栈：`Next.js 16` + `TypeScript` + `React 19` + `Tailwind CSS` + `PostgreSQL` + 本地文件系统上传。

## 功能

- 本地账号密码登录
- `httpOnly cookie` 登录态
- 受保护页面路由
- Calendar 首页月历
- Daily Record 当日聚合页
- Diary / Diet / Fitness / Plant / Todo 五个编辑页
- Fitness 支持有氧（时长）和无氧（组数、次数、重量、秒数），所有字段按需填写
  - 重量支持逗号分隔多个值（如 `40,50,60`），全角半角逗号均可，后端取平均值用于热量计算
  - 秒数用于平板支撑等计时类动作
  - AI（Gemini）仅负责查找动作对应的 MET 公式，后端根据年龄、体重、运动参数计算热量
- Mine / Basic Profile / Cycle Settings / Files
- 本地 PostgreSQL 存储结构化数据
- 本地 `uploads/` 存储文件本体

## 本地运行

1. 安装依赖

```bash
npm install
```

2. 编辑 `.env.local`

```env
DATABASE_URL=postgres://postgres:your_password@localhost:5432/postgres
AUTH_USERNAME=owner
AUTH_PASSWORD=greenleaf
SESSION_SECRET=change-this-to-a-long-random-string
WEATHER_CITY=Sydney
WEATHER_TIMEZONE=Australia/Sydney
# 可选：启用 Gemini 动作热量估算时再填写
# GEMINI_API_KEY=
# GOOGLE_API_KEY=
```

3. 初始化数据库

```bash
npm run db:init
```

4. 启动开发环境

```bash
npm run dev
```

5. 打开浏览器

- 本机访问：`http://localhost:3000`
- 手机通过 Tailscale 访问时，请使用你电脑在 Tailscale 上的 IP 和端口 `3000`

## 常用脚本

- `npm run db:init`：初始化 PostgreSQL 表结构和示例数据
- `npm run weather:update`：手动抓取并写入天气快照
- `npm run service:start`：使用 PM2 启动本地常驻服务
- `npm run service:stop`：停止本地常驻服务
- `npm run service:install`：安装 Windows 开机自启脚本

## 目录说明

```txt
app/
  login/
  (protected)/
    calendar/
    daily-record/[date]/
    diary/[date]/
    diet/[date]/
    fitness/[date]/
    plant/[date]/
    todo/[date]/
    mine/
      profile/
      cycle-settings/
      files/
  api/
components/
db/
lib/
scripts/
uploads/
proxy.ts
```

## 数据落点

- PostgreSQL:
  - `profiles`
  - `cycle_settings`
  - `daily_records`
  - `diary_entries`
  - `diet_logs`
  - `fitness_logs` / `fitness_exercises` / `fitness_calorie_formulas`
  - `global_todo_items`
  - `uploaded_files`
  - `weather_snapshots`
  - `period_logs`
- 本地文件：
  - `uploads/`

## 说明

- 项目按你后面更明确的要求，使用了本地 PostgreSQL 作为主要结构化存储，而不是 JSON 文件。
- `.env.local` 里是示例值，请改成你自己的本地 PostgreSQL 连接和登录账号密码。
- `db/schema.sql` 会创建表并写入一小份初始示例数据，方便第一次打开时不是空白页。
- `.postgres-data/` 和 `uploads/` 属于本地运行期数据，默认不提交到 Git。
