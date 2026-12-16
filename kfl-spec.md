# KFL 规格契约 — 43gg 外壳与大厅

本文件依据 [`skills/kasidia-frontend-law/SKILL.md`](./skills/kasidia-frontend-law/SKILL.md) 建立，**仅约束 43gg 统一外壳与大厅目录**（`src/App.tsx`、`src/shell/HomeHub.tsx`、`src/shell/AppErrorBoundary.tsx`、`src/index.css`）。

> **作用域边界**：各游戏点进去之后的视口内部完全自治——美术风格、色彩、2D/3D、像素/极简/涂鸦/写实、HUD 与交互节奏均由各自作品决定，**不受 KFL 约束，新增游戏无需在本文件追加子应用契约**。

## 上下文概览（Context）

- **当前模式 / 阶段**：Change / Stage 6（外壳基线固化）
- **适用范围**：仅限 43gg 统一外壳与大厅（`src/App.tsx`、`src/shell/*`、`src/index.css`）
- **视觉路径**：`Inherit`（外壳沿用瑞士暖纸极简设计系统）
- **授权依据**：外壳遵循 `AngleNaris/KFL` 前端法则，仓库文档统一采用简体中文

| 维度 | 已确立事实 / 范围界定 |
| :--- | :--- |
| 核心任务与主操作 | 在大厅快速浏览、按分类筛选、搜索并一键启动独立游戏；运行态随时一键返回大厅或刷新当前游戏 |
| 支持平台与视口 | 桌面宽屏（1280–1920px）与平板/手机竖屏（`390×844` 起）均无横向溢出 |
| 真实数据来源 | `src/apps/registry.ts` 为大厅目录唯一数据源；本地进度摘要读取真实 `localStorage` |
| 品牌与外壳视觉 | 品牌名 `43gg` / `43gg 大游戏`；瑞士暖纸主题（`#FAF8F4` 纸底、`#FFFFFF` 卡片、`#E4DFD5` 细边框、`#1C1917` 主墨、`#C2410C` 朱砂强调色）；克制小圆角（按钮 `6px`、筛选组 `8px`、卡片 `12px`） |
| 图标与字体 | `lucide-react` 线性图标 + 几何 SVG 封面；简体中文界面（`Noto Sans SC` + `Plus Jakarta Sans` + `JetBrains Mono`） |

---

## 外壳设计契约（Design Contract）

- **视觉优先级**：以克制、诚实的瑞士网格秩序呈现游戏目录，让封面与标题成为主角；零冗余文案、零假状态绿点、零大厅引擎空转。
- **三级对齐作用域（`ALN-2..4`）**：
  - **Page Frame**：`max-w-5xl` 居中容器，`px-6 sm:px-10`，顶栏与内容网格共享左右边缘。
  - **Region Layout**：自适应三列网格（`grid-cols-1 sm:grid-cols-2 lg:grid-cols-3`，`gap-6`）与紧凑列表切换。
  - **Component Interior**：封面区与文字区以 `1px` 细线（`#EFECE5`）分隔，标题单行截断（`min-w-0`）。
- **样式作用域隔离**：外壳语义变量由 `src/index.css` 持有；子游戏样式必须收进各自类名前缀或模块作用域，不污染全局 `@theme` 或外壳样式。
- **交互与焦点**：所有可交互项使用原生 `<button type="button">`，`:focus-visible` 采用 `#C2410C` 边框色切换而非刺眼外发光环，保留 `prefers-reduced-motion: reduce`。

---

## 外壳核验清单（Rule Checklist）

| Rule ID | 适用范围 | 等级 | 状态 | 依据 |
| :--- | :--- | :--- | :--- | :--- |
| `GOV-1` | 全仓文档与外壳 | required | pass | 全仓简体中文文档，外壳遵循 KFL，子游戏内部自治 |
| `ALN-2 / ALN-12` | 外壳顶栏与目录网格 | default | pass | 共用 `max-w-5xl px-6 sm:px-10` 左右锚点 |
| `REU-1 / REU-6` | 外壳色彩、字体、滚动条 | default | pass | 集中定义于 `src/index.css` 与 `APP_REGISTRY` |
| `MOT-6` | 外壳动画与过渡 | required | pass | `src/index.css` 声明 `prefers-reduced-motion: reduce` |
| `MIN-2 / CON-4` | 首页大厅与顶栏文案 | default | pass | 无凑数标语、无无序编号、无虚构统计 |
| `STA-2` | 外壳状态呈现 | required | pass | 零装饰性在线绿点与伪遥测 |
| `INT-1..3a` | 卡片、筛选器与顶栏按钮 | default | pass | 原生 `<button>` + `aria-pressed` + 朱砂边框焦点 |

---

本次平台提示沿用上述外壳规范。使用临时注册项验过 1440×900 键鼠与 390×844 模拟触屏的网格、列表、直达、刷新和返回。触屏看到仅桌面提示时不加载游戏，点击继续后才进入。另验过 844×390 横屏以及 640 和 1024 像素宽度，未测真机。

## 外壳决策日志（Decision Log）

| 日期 | 决策内容与理由 | 来源 | 影响范围 |
| :--- | :--- | :--- | :--- |
| 2026-11-12 | 确立外壳采用瑞士暖纸极简基线（`#FAF8F4` / `#1C1917` / `#C2410C`），后续大厅演进沿用 `Inherit`。 | 用户指令 + KFL | `src/App.tsx`、`src/shell/*` |
| 2026-11-12 | 仓库文档收敛为简体中文单语体系。 | 用户指令 | 全仓文档 |
| 2026-11-13 | 首页大厅升级为动态分类、实时搜索、网格/列表双视图、「随机 / 最新」排序切换与作品署名展示，面向任意数量新游戏无感扩容。 | 用户指令 | `src/shell/HomeHub.tsx`、`src/apps/registry.ts` |
| 2026-11-25 | 对外站点品牌统一为 `43gg` / `43gg 大游戏`，保持 `43gg.*` 存档命名空间不变。 | 用户指令 | `HomeHub.tsx`、`App.tsx`、`index.html` |
| 2026-12-04 | 明确收缩 KFL 作用域为**仅管外壳与大厅**；移出所有子游戏契约，解放各游戏内部美术风格、渲染技术与交互结构，杜绝风格趋同。 | 用户明确指令 | `kfl-spec.md`、`AGENTS.md` |
| 2026-12-16 | 平台由注册表声明。网格和列表沿用次级文字说明桌面限制，仅桌面作品在触屏入口先提示，允许继续。大厅、顶栏与返回操作保持双端支持。 | 用户放宽游戏适配要求，沿用 ALN-4、CON-1、INT-1、VER-2 | `HomeHub.tsx`、`App.tsx` |
