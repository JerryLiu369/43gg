# 参与贡献

43gg 是个人兴趣项目，欢迎提 Issue 和 PR。维护者会尽量查看，但不保证一定合入或及时回复。

## 项目怎么开发

`main` 是唯一的主分支，推送到 `main` 后会自动发布到 GitHub Pages。改动有两个来源：

- **Google AI Studio**：维护者每次从最新的 `main` 新建一个 AI Studio 工程，在里面开发新游戏，完成后强制推送回 `main`。AI Studio 内的 Agent 按 [`AGENTS.md`](AGENTS.md) 工作。
- **外部维护与 PR**：维护者使用的其他编码 Agent，以及外部贡献者，通过普通提交或 PR 修改 `main`。

AI Studio 的强制推送会覆盖它开工之后 `main` 上的新提交。所以 PR 合入后，维护者下一次在 AI Studio 开工前会先从最新 `main` 新建工程。如果你的 PR 合入后又消失了，请开 Issue 说明。

## 新增一款游戏

43gg 以年度最佳独立游戏和年度游戏为创作目标。《墨刃：一闪》和《曳星》的玩法深度与实机美术是新作的最低参照。作品的类型、风格和操作方式由创作者决定。

1. 先读 [工作区约定](AGENTS.md)、[游戏制作与试玩标准](docs/game-quality.md) 与 [长期兼容约定](docs/compatibility.md)。新作查重仅用 [注册表](src/apps/registry.ts) 和 `gh pr list --state open`，保持作品间创作隔离。
2. 根据原创机制、精通空间与视听潜力选题。先把最有挑战的可玩场景做精，再完成开场、发展、高潮和收束。按品类安排上手引导、难度和重玩体验。
3. 按 [最小接入契约](AGENTS.md#最小接入契约) 添加 React 或静态游戏，追加注册表、已发布 id 清单与 README 列表。署名填作者的 GitHub 用户名或笔名，模型填官方名称，多个用 ` + ` 连接，纯手写填「无」。
4. 核心逻辑放在独立模块，用 `node:test` 写确定性测试。新作还需提供 `playtests/<id>.spec.ts`，复现玩家的关键操作。打开实机截图，找出最弱的一段，修改后重新试玩。

## 提交前检查

使用 Node.js 22 或更高版本。

```bash
npm install
npm run apps:check
```

`apps:check` 检查 Git 跟踪的环境文件、必需文件、类型、单测、新作试玩脚本是否存在、构建和产物。PR 另用 Chromium 运行双端试玩，保存截图和失败轨迹 7 天。发布工作流仍运行 `apps:check`。

涉及界面的改动请在桌面 1440×900 和手机竖屏 390×844 实际操作，检查刷新与返回大厅。新作按 [双端试玩](docs/game-quality.md#双端试玩) 运行 `npm run game:play -- <id>.spec.ts`。PR 附实机截图或录屏，写明复现步骤和未验证项。

## 约定

- 自建文档只用简体中文，代码标识符与专有名词保留原文。
- 大厅与外壳遵循 [KFL](skills/kasidia-frontend-law/SKILL.md) 和 [外壳契约](kfl-spec.md)。各游戏有自己的美术和界面设计。
- 仓库公开，禁止提交密钥。提交信息推荐使用 [Conventional Commits](https://www.conventionalcommits.org/) 格式。

提交 PR 即表示你同意以本项目的 [MIT 许可证](LICENSE) 发布你的贡献。
