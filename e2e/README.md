# browse E2E

端到端 UI 测试通过本机 `browse` CLI/扩展驱动真实浏览器。代码在 `~/.pi/agent/mcp.json` 注册；CLI 默认从 `browse` 或 `~/.local/bin/browse.exe` 解析，也可用 `BROWSE_BIN` 指定。

## 日常命令

```bash
# 冒烟全流程：桌面 1440 + 移动 390（底栏 / 设置 sheet / 示例详情）
pnpm test:e2e

# 仅移动端冒烟（更快，改 mobile shell 时用）
pnpm test:e2e:mobile

# 真实翻译（sample-en + E2E_LLM_*）
pnpm test:e2e:live

# 完整 live：Mistral 双 Key + 真实字幕/视频素材
pnpm test:e2e:live-full

# 详细日志
E2E_VERBOSE=1 pnpm test:e2e
```

## 可选：真实 LLM 翻译

复制环境变量模板：

```bash
cp e2e/.env.example e2e/.env.e2e
```

编辑 `e2e/.env.e2e`：

```env
E2E_LLM_BASE_URL=https://api.mistral.ai/v1
E2E_LLM_API_KEY=key1|key2
E2E_LLM_MODEL=mistral-small-latest
```

多 Key 用 `|` 分隔，与应用内负载均衡一致。也可写在仓库根目录 `.env.local`（勿提交密钥）。

## 产物

- `e2e/output/report.txt` — 通过/失败清单（桌面 + 移动）
- `e2e/output/01-*.png` … — 桌面逐步截图
- `e2e/output/m-*.png` — 移动端截图
- `e2e/output/mobile-report.txt` — 仅 `test:e2e:mobile` 时写入

`e2e/output/` 已 gitignore。

## 说明

| 项 | 行为 |
|---|---|
| 开发服务器 | 默认在独立 `127.0.0.1:5174` 启动 Vite，与日常 `pnpm dev` 的 `5173` 隔离 |
| 已有 dev server | 默认不复用；`E2E_SKIP_SERVER=1` 可显式复用隔离 origin 上的服务 |
| 自定义 origin | 需同时设置 `E2E_BASE_URL`、`E2E_SKIP_SERVER=1`、`E2E_ALLOW_DESTRUCTIVE=1`，否则拒绝清理 |
| Windows | 绑定 `127.0.0.1`（避免纯 IPv6 导致白屏） |
| 浏览器会话 | 每个入口创建唯一 tab ID，只关闭自己的 tab，不触碰用户标签页 |
| 数据清理 | 只删除应用已知的 localStorage key 与 IndexedDB 数据库，结束后再次清理 |
| Live 凭据 | 仅注入内存 store，并临时阻止 `translation-config-v2` 持久化；结束时恢复并删除 |
| 可执行文件 | `BROWSE_BIN` / `browse` / `~/.local/bin/browse.exe` |

## 目录

```text
e2e/
  run.mjs           # 冒烟入口（桌面 + 移动）
  run-mobile.mjs    # 仅移动端冒烟
  run-live.mjs      # 完整 live 入口
  lib/              # browse / app-state / server / report / mobile-smoke
  fixtures/         # 提交进仓库的小字幕等
  output/           # 运行产物（忽略）
  .env.example
```

运行前确保浏览器扩展已连接：`browse status --json` 中 `connected` 与 `extension.connected` 均为 `true`。

E2E 会真实操作浏览器中的应用数据，因此默认使用独立 origin `http://127.0.0.1:5174`。不要指向日常开发 origin；确需自定义地址时必须显式设置 `E2E_ALLOW_DESTRUCTIVE=1`。
