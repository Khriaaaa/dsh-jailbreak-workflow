# 更新日志

格式遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循 [语义化版本](https://semver.org/lang/zh-CN/)。

## [1.4.0] - 2026-12-17

升级保留本机已有工作流、版本、模型配置与实例记录；导入端不再兼容旧版 `.wflite.zip` 工作流包。

### Changed

- 工作流导出包后缀统一调整为 `.wf.zip`（替代 `.jbwf.zip`），并同步更新官方工作流库 `Minglink/dsh-workflows` 全部 7 套工作流与清单。
- 移除对历史 `.wflite.zip`（`dsh-workflow-lite.workflow`）工作流包的导入兼容。

## [1.3.0] - 2026-12-16

升级保留本机已有工作流、版本、模型配置与实例记录，无需迁移。

### Added

- 模型控制台新增 Anthropic Messages 与 Google Gemini 原生协议支持，支持直接填写官方地址或对应中转网关并拉取模型目录。
- 支持本机与局域网模型服务（如 Ollama、LM Studio、vLLM）免填 API 密钥直接保存与调用，同时放行局域网 HTTP 地址。
- 恢复默认对接官方工作流库（`Minglink/dsh-workflows`），支持一键检查、SHA-256 校验安装与无损合并更新全部 7 套官方工作流；命令行 `update --all --include-new` 与 MCP `workflow_check_updates` 的 `includeNew` 支持一次性拉齐全部官方工作流。
- Studio 本机服务支持通过 `ALLOWED_ORIGINS` 环境变量配置受信任跨域来源白名单。

### Fixed

- 修复本机 Studio 服务返回通配符 `Access-Control-Allow-Origin: *` 导致任意网页可跨域访问接口与工具的问题（#8），改为按同源与白名单校验来源并拦截未授权跨域写入。
- 修复多模型调用在兼容网关返回大写或截断 `finish_reason`、数组形态 `message.content`、非 OAuth 强制 SSE 流式响应以及无末尾换行的流式分片时误报结果不完整的问题，并保留 8 MiB 超限与超时的原始报错。
- 修复直连模型执行时分支判定包含 Markdown 加粗、反引号、引号或代码块围栏导致流程中断的问题。
- 修复编辑已有模型时切换提供方或修改 Base URL 仍残留旧账号绑定导致保存失败的问题。

## [1.2.0] - 2026-12-12

全新安装不附带工作流，升级保留本机已有工作流、版本与实例记录。未绑定模型的工作流沿用原有执行方式。

### Added

- 新增画布右侧的「模型控制台」，支持管理模型、API 密钥账号和 ChatGPT 登录账号，也可接入 Cockpit Tools 的本机 API 服务。
- 支持为每个步骤单独选择模型，绑定随工作流保存，配置齐全后可直接执行整条流程，也可选中一个步骤单步试跑。
- 支持查看工作流进度、每次调用的输入与返回、耗时和 Token 用量，按账号汇总本次用量，DeepSeek 官方密钥账号可按需查询余额。
- 支持画布跟随当前调用、按轮次回看交接来源和停止执行，循环结束后再将结果传给后续步骤。
- 支持通过本机 MCP 或命令行从桌面 Agent 打开同一画布、执行已绑定的工作流和查询实例结果。

### Changed

- 优化首次启动体验，默认仅检查插件更新，配置工作流库后可继续使用 SHA-256 校验和合并更新。
- 优化大型工作流的打开、校验和运行速度，单条工作流的默认节点上限提高到 2,500，已设置的上限保持不变。
- 优化桌面 Agent 的实例隔离，每个进程独立跟踪当前实例，跨进程查询时请指定实例 ID。

## [1.1.0] - 2026-12-09

新增插件与官方工作流库双层自动检测更新 + SHA-256 校验一键无损同步，并针对多图列表读取、只读编译预览与独立画布交互完成三项核心性能优化。

### Added

- 新增双层自动更新引擎（`src/shared/update.ts`、`src/host/update/checker.ts`）：自动检测 GitHub Releases 插件新版本（严格 Semver 2.0.0 比对）以及 `Minglink/dsh-workflows` 仓库的 `catalog.json` 官方 7 套工作流清单；内置 6 小时 TTL 缓存、ETag 条件请求（304 省限额）、5 秒超时与离线静默降级。
- 新增官方工作流包一键安全同步：严格校验下载源白名单（仅允许 GitHub 官方域或显式配置的镜像源）、32 MiB 体积上限与 SHA-256 完整性摘要，已存在的工作流自动以无损 `merge` 模式导入并保留用户自定义版本。
- DeepSeek Harness 原生界面新增顶栏更新红点、设置页「版本与自动更新」卡片（含 `checkUpdates` 实时开关、一键检查、发布说明 / 本地包下载与升级命令复制），以及工作流页「官方工作流库」同步面板。
- Cyber-Frost 独立 Studio 与 Antigravity Sidecar 新增 `/api/updates`、`/api/updates/install` 接口、顶栏版本/更新胶囊与官方库一键同步弹窗。
- MCP Server 新增 `workflow_check_updates` 工具，CLI 新增 `dsh-workflow check-updates [--force] [--json]` 与 `dsh-workflow update [<name> | --all]` 命令。
- 内置起始工作流包同步至最新 `破甲制作 v4`，配套 `Minglink/dsh-workflows` 全量 7 套工作流均支持 `runState` 画布实时进度追踪（`破甲词采撷` 升级至 `v2`）。

### Changed

- 仓储 `WorkflowEntry` 列表元数据缓存新增 `edgeCount` 字段，彻底消除 Studio、MCP Resource 与 Antigravity Sidecar 列表接口中的 N+1 全量 `load()` 磁盘风暴。
- `compileDocument` 只读预览路径（`instance === undefined`）新增 64 项有界 LRU 预览缓存（按规范文档完整 SHA-256 摘要与编译选项索引），反复预览大型工作流亚毫秒响应且图改动即刻失效。
- 优化 Cyber-Frost Studio 拖拽与悬停渲染为 `requestAnimationFrame` 合帧调度，拖拽期间跳过 `measureNodes()` 避免 DOM 布局抖动，并新增 `POST /api/wf-positions` 持久化节点拖拽与自动排版坐标。

## [1.0.0] - 2026-12-09

首个 1.0.0 正式版本：确立独立品牌与运行时标识，并针对大规模、重计算、百千级工作流与实例的长期稳定运行和可复现交付完成全链路重构。从历史旧版升级时，首次启动会自动将旧数据目录里的工作流、模板、版本、记忆、资料与实例记录一次性非破坏性复制到 `~/.dsh/jailbreak-workflow`，旧目录原样保留。

### Added

- 支持 DeepSeek Harness（0.2.x 原生插件）、Google Antigravity（原生 Sidecar 与 MCP App）、Claude Code、OpenAI Codex、Grok 及独立浏览器 Studio 共用同一份工作流库与 Skill 目录。
- 内置「破甲制作 v3」十步多回路研究工作流包（`presets/破甲制作.jbwf.zip`）与 `jailbreak-research` Skill，首次启动自动预置。
- 新增基于有界并发与 stat/SHA-256 双重校验的 4096 项 LRU 磁盘解析缓存，百千条工作流与实例目录冷热切换稳定无抖动。
- 新增工作流中心与切换器的渐进分页加载（80 条分批渲染）与大列表动画保护，千级工作流与实例检索、切换保持流畅。
- 新增非阻塞异步工作流包压缩与解包管线，导入导出大型工作流包不再阻塞主事件循环。
- 新增工作流记忆与版本快照、节点与提示词级差异对比、画布实时看板展示与独立 `SKILL.md` 导出能力。
- 新增首次升级自动一次性非破坏性数据迁移，自动将历史旧目录数据复制到 `~/.dsh/jailbreak-workflow`。

### Changed

- 全面独立品牌与运行时体系：插件标识、RPC 通道与设置命名空间统一为 `jailbreak-workflow`，模型工具统一为 `jailbreak_workflow`，默认数据目录为 `~/.dsh/jailbreak-workflow`（环境变量 `JAILBREAK_WORKFLOW_DATA_DIR` / `JAILBREAK_WORKFLOW_SKILLS_DIR`），工作区运行目录为 `.jailbreak-workflow/runs/`。
- 导出工作流包格式升级为 `.jbwf.zip`（清单类型 `dsh-jailbreak-workflow.workflow`），导入端继续静默兼容历史 `.wflite.zip` 工作流包。
- 重构图拓扑分析、资源聚合、全量校验、计划编译、运行状态校验与游标推进为严格线性复杂度，大幅提升大图与多轮长循环的计算与复现性能。
- 优化大规模存储统计、批量实例清理与记忆引用反向索引为单次遍历与有界并发执行，避免 Windows 句柄耗尽与临时文件改名竞争。
- 优化 DeepSeek Harness 0.2.2-rc.x 兼容性，完整覆盖 `0.2.0` / `0.2.1` / `0.2.2+` 的插件清单、peer 区间与桌面端加载路径。

### Other

- 不兼容变更：模型工具名由旧名改为 `jailbreak_workflow`，插件通道改为 `jailbreak-workflow`，工作区新实例目录改为 `.jailbreak-workflow/runs/`，浏览器偏好键改用 `jailbreak-workflow.*` 前缀；历史数据目录会在首次启动时自动复制迁移，历史 `.wflite.zip` 工作流包可直接导入。
