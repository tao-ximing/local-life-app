# Sprout Life

一个本地运行、单人使用、适合手机访问的生活记录 Web App。
技术栈：`Next.js 16` + `TypeScript` + `React 19` + `Tailwind CSS 4` + `PostgreSQL` + 本地文件系统上传。

## 功能

- 本地账号密码登录；会话存在数据库里，退出登录即作废，改账号或密码后旧会话全部失效
- Calendar 首页月历（周期阶段底色、当天有记录的圆点、天气、长期待办）
- Daily Record 当日聚合页
- Diary / Diet / Fitness 三个按天编辑页，均可附照片；Todo 为不按天的长期待办
- Fitness 支持有氧（时长）和无氧（组数、次数、器械重量、秒数），字段按需填写
  - 热量 = MET × 个人体重（kg）× 运动时长（小时），上下浮动 12% 作为区间；未设置体重时按 55 kg 计
  - 无氧的运动时长由组数、次数（或每组秒数）、每次秒数、组间休息推算
  - 器械重量和年龄目前只做记录，不参与计算
  - MET 公式优先用本地缓存和内置预设；都没有时才请求 Gemini（经本机 agy CLI）查公式，结果缓存复用
- Diet 可用 Gemini（经本机 agy CLI）估算全天热量区间
- Mine：Basic Profile / Cycle Settings（含真实经期记录）/ Files

## 首次安装（Linux）

需要 Node.js 22+ 和本机 PostgreSQL（这一步需要 sudo，在系统终端里执行）：

```bash
sudo apt install -y postgresql
sudo -u postgres createuser "$USER"
sudo -u postgres createdb -O "$USER" sprout
```

安装依赖：

```bash
npm install
```

新建 `.env.local`（不提交到 Git）：

```env
# 本机 Unix socket + peer 认证，无需数据库密码；把 ttm 换成你的系统用户名
DATABASE_URL=postgresql://ttm@/sprout?host=/var/run/postgresql
AUTH_USERNAME=owner
AUTH_PASSWORD=请改成你自己的密码
# 至少 16 位随机字符串，生成：openssl rand -hex 32
SESSION_SECRET=
# 可选：热量估算用的 agy 模型（默认 gemini-3.8-flash-low,gemini-4-neon-low）和每个模型的超时
# GEMINI_MODELS=
# GEMINI_TIMEOUT_MS=20000
```

热量估算需要这台机器上装好并登录 agy（Antigravity CLI，`agy -p /quota` 能跑通），用 Gemini 订阅额度，不需要 API key。

初始化数据库（建表、补列、执行未跑过的迁移；可重复执行）：

```bash
npm run db:init
```

天气地点固定在 `lib/app-location.json`（城市名、坐标、时区在同一处），全应用的"今天"也按这里的时区算。

## 开发

```bash
npm run dev
```

本机打开 `http://localhost:3000`。

## 常驻运行（Linux + Tailscale，给手机用）

和本机其他常驻服务同一套做法：应用只监听 `127.0.0.1:8780`，由 `tailscale serve` 以 HTTPS 转发进来，仅 tailnet 可见（未开 Funnel），不暴露到局域网或公网。

- 进程：systemd 用户服务 `~/.config/systemd/user/sprout-life.service`（仓库里有一份 `deploy/sprout-life.service`），运行 `next start -p 8780 -H 127.0.0.1`，开机自启（本机 `Linger=yes`，注销后仍运行）
- 转发：`tailscale serve --bg --https=8780 http://127.0.0.1:8780`
- 手机访问：`https://<本机的 tailnet 域名>:8780`（`tailscale serve status` 可查）

`deploy/sprout-life.service` 里的工作目录和 Node 路径是本机的（`/home/ttm/local-life-app`、`/usr/bin/node`），换机器要先改。

```bash
# 首次安装服务（先完成上面的"首次安装"）
npm run build
mkdir -p ~/.config/systemd/user
cp deploy/sprout-life.service ~/.config/systemd/user/
systemctl --user daemon-reload && systemctl --user enable --now sprout-life
tailscale serve --bg --https=8780 http://127.0.0.1:8780

# 改代码后上线（服务启动时会自动应用新的数据库迁移）
npm run build && systemctl --user restart sprout-life

# 状态 / 日志
systemctl --user status sprout-life
journalctl --user -u sprout-life -n 50 --no-pager
tailscale serve status

# 停用
systemctl --user disable --now sprout-life
tailscale serve --https=8780 off
```

## 常用脚本

- `npm run db:init`：应用 `db/schema.sql` 和 `db/migrations/` 里尚未执行的迁移
- `npm run weather:update`：手动抓取并写入当天天气快照（平时每天第一次打开日历时会自动刷新）
- `npm run lint`：ESLint

## 数据与隐私

- 结构化数据在本机 PostgreSQL；上传文件在 `uploads/`（不提交到 Git）
- 上传限制：单个文件 25 MB，一次最多选 20 个（浏览器先整批检查，再逐个上传）；照片仅接受 JPEG / PNG / WebP / GIF / HEIC / AVIF
- 日记、饮食、健身的照片会在服务端压缩（长边 2048、JPEG、去掉 EXIF/GPS），不保留原图；想留原件请放到文件库
- 只有文件头与声明类型相符的图片、PDF 和常见音视频会在浏览器里直接预览，其余文件一律以下载方式返回
- Gemini（经本机 agy CLI）：饮食估算会发送餐单、备注和年龄、身高、体重；健身估算只发送缺公式动作的名称和组数、次数、时长等参数。照片和文件从不发送。agy 会在本机 `~/.gemini/antigravity-cli/` 保存这些对话

架构和数据流见 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)，行为和数据格式变更见 [CHANGELOG.md](CHANGELOG.md)。
