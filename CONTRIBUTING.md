# 参与贡献

43gg 是个人兴趣项目，欢迎提 Issue 和 PR。维护者会尽量查看，但不保证一定合入或及时回复。

## 项目怎么开发

`main` 是唯一主分支，合入后自动发布到 GitHub Pages。请从最新 `main` 开独立分支，提交到自己的可写远端，向上游 `main` 发起 PR。不要直接覆盖主分支。Google AI Studio 用户也应从最新版本新建工程并保留无关文件，`.aistudio/` 不入库。

给编码 Agent 的默认委托是新会话中只发「请进行一下工作」。[工作区约定](AGENTS.md) 规定从选题到交付 PR 的完整流程。需要比较不同 Agent 时，参照[一句话创作评测](docs/benchmark.md)记录条件和试玩结果。明确的维护、问答或局部请求仍按原任务执行。

## 新增一款游戏

43gg 以年度最佳独立游戏和年度游戏为创作目标。作品的类型、风格和操作方式由创作者决定。参照[顶尖独立游戏、世界级大作与旷世神作](docs/game-quality.md#先校准眼光)，找出你最想让玩家记住的一刻，优先把它做成可玩的场景。

1. 先读 [工作区约定](AGENTS.md)、[游戏制作与试玩标准](docs/game-quality.md) 与 [长期兼容约定](docs/compatibility.md)。新作查重仅用 [注册表](src/apps/registry.ts) 和 `gh pr list --state open`，保持作品间创作隔离。
2. 根据原创机制、精通空间与视听潜力选题。按[一个游戏一个包](docs/game-package.md)在包内先写简短设计，选择合适的平台，素材和测试放在本作目录里。先把最有挑战的可玩场景做精，再完成开场、发展、高潮和收束。按品类安排上手引导、难度和重玩体验。
3. 按 [最小接入契约](AGENTS.md#最小接入契约) 添加 React 或静态游戏，追加注册表、已发布 id 清单与 README 列表。署名填作者的 GitHub 用户名或笔名，模型填官方名称，多个用 ` + ` 连接，纯手写填「无」。
4. 核心逻辑放在独立模块，用 `node:test` 写确定性测试。新作在包内提供 `tests/<id>.spec.ts`，复现玩家的关键操作。打开实机截图，找出最弱的一段，修改后重新试玩。

## 提交前检查

推荐使用 Node.js 22 最新补丁版（22.18 及以上）。

```bash
npm install
npm run apps:check -- --quick  # 迭代时省去构建
npm run apps:check            # 交付代码前执行完整检查
npx playwright install chromium  # 首次运行浏览器试玩前安装
```

`apps:check` 检查 Git 跟踪的环境文件和本地草稿、必需文件、类型、单测、新作试玩脚本是否存在、构建和产物（含静态游戏入口的本地资源引用）。PR 按改动选择浏览器试玩。只改包内设计、根目录 Markdown 或 `docs/` 时走快速检查。修改单个游戏包通常只试玩这一款，修改外壳或注册表时全量试玩。CI 的 `playtests` 产物保留原图、对照图和失败轨迹 7 天。发布工作流仍运行 `apps:check`。

外壳改动在桌面 1440×900 和手机竖屏 390×844 实际操作。新作按[声明平台](docs/game-quality.md#平台与试玩)运行 `npm run game:review -- <id>`，打开 `test-results/<id>-review.png`。按 [PR 模板](.github/pull_request_template.md) 写明实机证据位置、复现步骤、返工和未验证项。

## 约定

- 自建文档只用简体中文，代码标识符与专有名词保留原文。
- 大厅与外壳遵循 [KFL](skills/kasidia-frontend-law/SKILL.md) 和 [外壳契约](kfl-spec.md)。各游戏有自己的美术和界面设计。
- 仓库公开，禁止提交密钥。提交信息推荐使用 [Conventional Commits](https://www.conventionalcommits.org/) 格式。

提交 PR 即表示你同意以本项目的 [MITNC-1.0 许可证](LICENSE) 发布你的贡献。
