# Workflow Studio — Antigravity Plugin

Native Google Antigravity plugin bundle for `@minglink/dsh-jailbreak-workflow`.

## Features

- **Model console** — Open the product canvas with `workflow_canvas`. Use `workflow_trace` to inspect calls by instance. Fresh installs have an empty library.

- **Native Side Pane & Sidebar Canvas**: `workflow_studio` renders as an Antigravity MCP App (`ui://dsh-workflow/studio.html`).
- **Shared Storage with DeepSeek Harness**: Reads/writes `~/.dsh/jailbreak-workflow` and `~/.agents/skills` so workflows imported in DSH, Codex, Claude Code, or Antigravity stay 100% in sync.
- **Full 17-Action Graph Engine**: Complete `jailbreak_workflow` tool parity + `.wf.zip` import and standalone `SKILL.md` export.

## Install

```bash
npx -y https://github.com/Minglink/dsh-jailbreak-workflow/releases/download/v1.4.0/minglink-dsh-jailbreak-workflow-1.4.0.tgz setup antigravity --install
```
