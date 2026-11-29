# EggTranslate 设计语言

> **Neutral 专业桌面客户端**
> shadcn/Radix 语义 token · 三层中性色结构 · 高密度数据网格 · 等宽数字 · 细滚动条 · 浅色为一等公民，深色同结构配套

本文档描述**当前已上线的 UI 约定**（以仓库实现为准）。新增界面时对齐本文；历史文件里少量硬编码若无碍观感，不强制一次性清扫。

---

## 设计模型：客户端，不是网页

借鉴 VS Code / Linear / Aegisub 的结构语言：

- **三层结构**：`--wb-bg` 灰壳（顶栏/侧栏/画布）→ `--wb-panel` 内容面（编辑器/卡片/抽屉）→ `--wb-panel-2` 凹槽（hover 行底 / chip / 分段轨）。浅色下壳与内容都偏白、靠发丝边分层；深色统一转暗。内嵌的 Dialog/Sheet/AlertDialog 使用 `--card`/`--popover` 语义面。
- **主表单输入**：统一走 shadcn `Input` / `Textarea` / `Select`：白底（`--background`）+ 细边（`--input`）+ focus-visible ring（`--ring`）；hover 只加深边，focus 不换底。避免「灰胶囊 → 突然变白」的跳变。
- **窗口标题栏**：44px，三段网格（左品牌 / 正中分段导航 / 右系统钮），导航永远居中。
- **密度**：UI 正文 13px、辅助 11.5–12.5px；桌面字幕行固定 **68px**（`.se-row`）；900px 视口下可用列表区约可放 **~11 行**。移动端为堆叠可变高卡片，虚拟列表 `estimateSize ≈ 128`，由 `measureElement` 实测校正。
- **细滚动条**：仅 `.workbench` / `.m-shell` 8px 槽（视觉 4px，2px transparent border + `padding-box` 内缩），Firefox `scrollbar-width: thin`；portal 到 body 的弹层不套用此规则，避免全局网页感。
- **键盘优先**：Radix/shadcn 控件（带 `data-slot`）用 Tailwind `focus-visible:ring`；遗留壳层控件在 `.workbench` / `.m-shell` 下用 2px `outline: var(--wb-brand)`。`::selection` 为中性浅底；快捷键渲染为 `kbd` 键帽。
- **断点**：`<900px` 走 `MobileShell`（`useIsMobile` / `MOBILE_BREAKPOINT_PX = 900`）；`≥900px` 走桌面 workbench 双栏。与 `workbench.css` 堆叠媒体查询对齐，避免 768–900 半桌面无底栏路径。

---

## Token 体系：shadcn 语义 token + 兼容别名

| 体系 | 用途 | 定义位置 |
|------|------|----------|
| `--background` / `--foreground` / `--card` / `--popover` / `--primary` / `--muted` / `--border` / `--input` / `--ring` / `--destructive` 等 | shadcn/Radix 语义色（HSL 三元组） | `src/index.css` |
| `--apple-*` / `--wb-*` / `--palette-*` | 遗留别名，**一律映射**到上面的语义 token | `src/theme/palette.css` |
| Tailwind `colors` / `borderRadius` | 让 `bg-primary`、`text-muted-foreground`、`rounded-md` 等工具类解析语义 token | `tailwind.config.js` |

品牌/强调色现为**中性色**：`--wb-brand` 与 `--apple-blue` 均指向 `hsl(var(--foreground))`；`--primary` 浅色近黑、深色近白，`--primary-foreground` 反向。旧称 `--apple-blue` 仅作为兼容别名保留，**不再代表蓝色**。

移动端补充：`src/mobile.css`（`.m-*` 类），消费同一套 token。

---

## 颜色（浅色默认）

| Token | 值 | 用途 |
|-------|-----|------|
| `--background` / `--foreground` | `0 0% 100%` / `0 0% 3.9%` | 页面底色 / 主文字 |
| `--card` / `--card-foreground` | `0 0% 100%` / `0 0% 3.9%` | 内容面（编辑器/卡片/抽屉） |
| `--popover` / `--popover-foreground` | `0 0% 100%` / `0 0% 3.9%` | 菜单、浮层面 |
| `--primary` / `--primary-foreground` | `0 0% 9%` / `0 0% 98%` | 主 CTA（中性实心） |
| `--secondary` / `--muted` / `--accent` | `0 0% 96.1%` 各档 | 次要操作 / 凹槽 / hover |
| `--border` / `--input` | `0 0% 89.8%` | 发丝线 / 输入框边 |
| `--ring` | `0 0% 3.9%` | 键盘焦点环 |
| `--destructive` / `--destructive-foreground` | `0 84.2% 60.2%` / `0 0% 98%` | 危险动作 |
| `--palette-success` / `--apple-success` | `#16a34a` | 完成状态（仅状态色） |
| `--palette-warning` / `--apple-warning` | `#d97706` | 警告/待配置提示 |
| `--wb-scroll` / `--wb-scroll-hover` | `hsl(var(--border))` / `hsl(var(--input))` | 壳层滚动条 thumb |

兼容别名映射（见 `src/theme/palette.css`）：`--wb-panel` → `--card`、`--wb-panel-2` → `--muted`、`--wb-brand` → `--foreground`、`--apple-blue-soft` → `foreground 6%` 混色。

### 允许的局部用法（现状）

- **图标**：界面图标统一 `@remixicon/react`；服务商品牌图为 `public/icons/providers/` 下的本地 SVG（Lobe 图标集），经 `ProviderIcon` 消费，暗色下 mono 图反相。
- **`theme_color` / manifest**：`index.html` 按 `prefers-color-scheme` 给白/黑，`public/manifest.webmanifest` 为 `#ffffff`；不注册 Service Worker。
- **ErrorBoundary**：全页错误降级面用 `Card` + `destructive` 浅底，不做日常工作台 CTA。
- **历史统计**：统计数字用 `tabular-nums`，不额外发明主色。

### 仍建议避免

- 主操作按钮使用绿/紫等状态色实心块（成功绿只表示「已完成」）
- 在组件里新写主题 hex；先找语义 token 或兼容别名
- 给 portal 浮层重新发明一套颜色；复用 `bg-popover` / `bg-card`

---

## 暗色主题

通过 `html.dark`（`themeStore` 在 `documentElement` 上切换）、或 `.workbench[data-theme='dark']` / `.m-shell[data-theme='dark']` 同步 `color-scheme`。语义 token 在 `.dark` 下整体反转（见 `src/index.css`）：

| Token | 暗色值 | 说明 |
|-------|--------|------|
| `--background` / `--foreground` | `0 0% 3.9%` / `0 0% 98%` | 深底 / 浅字 |
| `--card` / `--popover` | `0 0% 3.9%` | 内容面 / 浮层面 |
| `--primary` / `--primary-foreground` | `0 0% 98%` / `0 0% 9%` | 主 CTA 反相 |
| `--secondary` / `--muted` / `--accent` | `0 0% 14.9%` | 凹槽与 hover |
| `--border` / `--input` | `0 0% 14.9%` / `0 0% 18%` | 发丝线 / 输入框边 |
| `--ring` | `0 0% 83.1%` | 焦点环 |
| `--destructive` | `0 62.8% 30.6%` | 危险动作 |
| `--palette-shadow` / `--wb-shadow` | `0 1px 2px rgb(0 0 0 / 30%)` | 阴影加深 |

默认浅色。

---

## 尺寸与布局

| Token | 值 | 用途 |
|-------|-----|------|
| `--wb-top-h` | `44px` | 标题栏 |
| `--wb-sidebar-w` | `288px` | 侧栏 |
| Button `default` / `sm` / `lg` / `icon` | `h-9` / `h-8` / `h-10` / `size-9` | 现控件高度节奏 |
| Input | `h-9` | 表单默认输入 |
| `--radius` / Tailwind `md` / `lg` / `xl` | `0.5rem` / `6px` / `8px` / `12px` | 控件 / 卡片 / 浮层圆角 |

壳层网格：`.workbench` = `grid-template-rows: var(--wb-top-h) 1fr`，浮层（设置抽屉、菜单、确认框）走 Radix Portal 到 `document.body`，**不是** grid 子项。

---

## 字体与数字

- UI 字体栈：`--apple-font-stack`（`ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif`）
- **等宽数字**：`--wb-font-mono` + `tabular-nums`，用于时间码、`#` 序号、Tokens 计数、百分比、进度标签
- 字号节奏：标题栏/正文 13px，辅助 12.5px，标签/表头 10.5–11.5px

---

## 关键组件语言

- **主导航**：标题栏正中 `.wb-seg.wb-seg-nav` 分段控件；active 段 = 内容面凸起 + 发丝边
- **侧栏任务行**：选中 = `--wb-panel` 白块凸起 + 内嵌发丝边；hover = `--wb-panel-2`；阶段 chip 用 `Badge`，进度用 `Progress`
- **字幕网格**：表头大写 + 底部发丝线；行间 1px 分隔；时间码 mono 11.5px；语言/筛选/热词用 Radix `Select`
- **空工作区**：居中拖放面板 + 主/次 CTA + `kbd` 键帽；空态、加载态、错误态都要有明确文案
- **浮层**：Radix `Dialog` / `Sheet` / `AlertDialog`，遮罩 `bg-black/50`（无 blur），层级 Dialog/Sheet `2300/2301`、AlertDialog `2400/2401`、菜单/Select `2500`（导出菜单显式 `10000`）；`ConfirmDialog` 默认焦点在取消按钮
- **动效**：portal 浮层用 `tailwindcss-animate` 的 `data-[state]` 动画；仍保留 framer-motion 的局部（字幕编辑器模态、折叠面板）统一走 `useReducedMotion`

---

## 按钮

统一 `import { Button, IconButton, buttonVariants } from '@/components/ui'`，基于 `class-variance-authority`：

| variant | 用途 |
|---------|------|
| `default` | 页面/弹窗主操作（中性实心） |
| `secondary` | 测试、导入、次要 |
| `outline` | 次级框钮、取消、工具条 |
| `ghost` | 最低权重文本按钮 |
| `destructive` | 清空、删除（危险实心） |
| `link` | 内联链接式动作 |

尺寸：`default` `h-9`、`sm` `h-8`、`lg` `h-10`、`icon` `size-9`；`IconButton` 必须传 `label`（同时作为 `aria-label` 与 `title`）。壳层遗留 `.wb-tool` / `.wb-nav-btn`、侧栏 `.wb-proj-*` 仍可用，但新代码优先 Button primitive。
**动效**：颜色/阴影变化为主，避免夸张 `scale`。

---

## 滚动条与焦点（见 `src/index.css`）

- `.workbench` / `.m-shell`：`::-webkit-scrollbar` 8px，thumb `var(--wb-scroll)` + 2px transparent border + `background-clip: padding-box`
- Firefox：`.workbench` / `.m-shell` 使用 `scrollbar-width: thin`
- `::selection`：`color-mix(in srgb, var(--apple-blue, #0071e3) 20%, transparent)`，其中 `--apple-blue` 现为中性前景色
- 带 `data-slot` 的 shadcn 控件用 Tailwind `focus-visible:ring`；遗留控件在 `.workbench` / `.m-shell` 下用 2px `outline: var(--wb-brand)`

---

## 组件入口

```
src/components/ui/Button.tsx / Input.tsx / Textarea.tsx / Label.tsx
src/components/ui/Dialog.tsx / Sheet.tsx / AlertDialog.tsx / DropdownMenu.tsx / Select.tsx
src/components/ui/index.ts
src/components/common/ProviderIcon.tsx   // Lobe 品牌图 + Remix fallback
src/theme/palette.css                    // 遗留 token → 语义 token 映射
src/index.css                            // 语义 token / 滚动条 / 选中色 / 焦点环
src/workbench.css                        // --wb-* 壳层 + 编辑器 se-*
src/mobile.css                           // 移动壳
tailwind.config.js                       // 语义色 / 圆角 / tailwindcss-animate
```

---

## 检查清单（PR 自检）

- [ ] 新界面是否复用语义 token（`bg-background` / `bg-card` / `bg-popover`），而不是发明新底色？
- [ ] 主 CTA 是否用 `Button default` 或 `bg-primary`，危险动作是否用 `destructive`？
- [ ] 数字（时间/计数/百分比）是否用了 `--wb-font-mono` + `tabular-nums`？
- [ ] 是否引入新硬编码色？有理由吗？
- [ ] 弹层是否走 Radix Portal、有可读标题与正确层级，Esc/焦点行为是否正常？
- [ ] Loading / Empty / Error / Disabled 四态是否齐全？
- [ ] 暗色下正文、边框、主色是否可读？
- [ ] 业务逻辑是否落在 service，而不是堆进组件或 config store？
