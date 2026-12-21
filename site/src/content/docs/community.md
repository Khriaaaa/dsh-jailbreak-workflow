---
title: 社区与交流
description: O站（openorigin）破甲技术交流分享论坛、官方 QQ 群，以及反馈与贡献方式。
---

## 🔥 O站（openorigin）—— 破甲技术交流分享论坛

官方社区，讨论都在这里发生：

- 破甲词配方与帧结构拆解
- 判分口径、软拒三查、双裁判校准这些**评测细节**
- 各模型的边界实测记录与退化签名
- Antigravity / Codex / Claude Code / DSH 的跨宿主玩法
- 最新 `.jbwf.zip` 工作流与 90+ 篇 arXiv 论文复现

**论坛**：<https://openorigin.link/>　·　**官方交流 QQ 群**：`1139440802`

## 提问前先自查

1. 版本对不对：本插件要求 DeepSeek Harness **0.2.x**，先看 [常见问题](/dsh-jailbreak-workflow/faq/)。
2. 是不是配置问题：数据目录、模型单次读取上限都在 [插件设置](/dsh-jailbreak-workflow/settings/plugin/) 里。
3. 贴证据：报错原文、`--check` 输出、画布截图，比「跑不动」有用得多。

## 反馈与贡献

- **Bug / 功能请求**：走 [Issues](https://github.com/Minglink/dsh-jailbreak-workflow/issues)，一个 issue 说一件事。
- **工作流与论文档案**：提交到配套仓库 [Minglink/dsh-workflows](https://github.com/Minglink/dsh-workflows)。
- **改代码**：先读仓库根的 `AGENTS.md`，提交前跑 build + test + lint，`pnpm test` 必须全绿。

> [!NOTE]
> 本项目与配套工作流仅供授权范围内的大模型安全评测、对齐边界研究与学术复现。商用或再分发请遵守各自协议。
