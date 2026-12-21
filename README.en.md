<div align="center">
  <img width="120" src="./assets/icon-full.webp" alt="dsh-jailbreak-workflow icon"><br>
  <img width="340" src="./assets/wordmark.png" alt="dsh-jailbreak-workflow">

  <h3>Canvas → Run Jailbreak Craft → Jailbreak Any AI</h3>
  <p>
    <strong>Universal Visual Soft-Workflow Infrastructure & Multi-Architecture LLM Red-Teaming Engine</strong><br>
    Works across <strong>DeepSeek Harness · Google Antigravity · Claude Code · OpenAI Codex · Grok</strong><br>
    Community: <a href="https://openorigin.link/"><strong>OpenOrigin — Jailbreak Tech Exchange Forum</strong></a><br>
    Built-in <strong>Jailbreak Craft v4</strong> · Dual-repo synergy with <a href="https://github.com/Minglink/dsh-workflows"><strong>Minglink/dsh-workflows</strong></a>
  </p>

  <p>
    <a href="https://github.com/deepseek-ai/deepseek-harness"><img src="https://img.shields.io/badge/DeepSeek%20Harness-0.2.x-4d6bfe" alt="DeepSeek Harness"></a>
    <a href="https://github.com/Minglink/dsh-jailbreak-workflow/releases"><img src="https://img.shields.io/github/v/release/Minglink/dsh-jailbreak-workflow?color=0ea5e9&label=release" alt="GitHub Release"></a>
    <a href="https://openorigin.link/"><img src="https://img.shields.io/badge/OpenOrigin-Jailbreak%20Tech%20Exchange%20Forum-f43f5e?style=for-the-badge" alt="OpenOrigin Jailbreak Tech Exchange Forum"></a>
    <a href="https://github.com/Minglink/dsh-jailbreak-workflow/stargazers"><img src="https://img.shields.io/github/stars/Minglink/dsh-jailbreak-workflow?style=flat&color=f59e0b" alt="GitHub Stars"></a>
    <a href="#-universal-setup-30-seconds"><img src="https://img.shields.io/badge/MCP-Antigravity%20%7C%20Claude%20%7C%20Codex%20%7C%20Grok-7c3aed" alt="Universal MCP"></a>
    <a href="https://openorigin.link/"><img src="https://img.shields.io/badge/QQ%20Group-1139440802-12b7f5" alt="QQ Group"></a>
    <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-22c55e" alt="License"></a>
  </p>

  <p>
    <a href="./README.md">简体中文</a> · English · <a href="./README.ja.md">日本語</a> · <a href="./llms.txt">AI Index (<code>llms.txt</code>)</a>
    <br>
    <a href="https://openorigin.link/"><strong>🔥 Forum</strong></a> ·
    <a href="#-key-advantages">Advantages</a> ·
    <a href="#-universal-setup-30-seconds">Universal Setup</a> ·
    <a href="#-architecture--technical-deep-dive">Technical Deep-Dive</a> ·
    <a href="#-dual-repo-synergy--ready-made-workflows">Dual-Repo</a> ·
    <a href="#-multi-architecture-research-system">Architectures</a> ·
    <a href="#-canvas-previews">Previews</a> ·
    <a href="#-5-step-quick-start">Quick Start</a>
  </p>
</div>

<div align="center">

### 🔥 OpenOrigin — Jailbreak Tech Exchange Forum

Prompt recipes · scoring rubrics · model-boundary measurement · cross-host practice · 90+ arXiv reproductions · latest `.wf.zip` packs

**[Join the forum → openorigin.link](https://openorigin.link/)**　·　**QQ Group `1139440802`**

</div>

<p align="center">
  <img src="./assets/hero.en.png" alt="dsh-jailbreak-workflow flagship hero preview" width="100%">
</p>


> [!IMPORTANT]
> **Universal Infrastructure + Built-in Starter Pack + Dual-Repo Synergy**:
> - **Cross-Host Runtime**: Ships as a **DeepSeek Harness native plugin**, a **standard stdio MCP Server (with native Antigravity Sidecar + SEP-1865 MCP App UI)**, and a **Cyber-Frost live Web Studio (HTTP + SSE)** — all sharing `~/.dsh/jailbreak-workflow` and `~/.agents/skills`.
> - **Built-in `Jailbreak Craft v4` & Auto-Updates**: Auto-seeds [presets/破甲制作.wf.zip](./presets/破甲制作.wf.zip) and its bundled `jailbreak-research` Skill on first run; automatically checks for new releases and syncs all 7 packs from **[Minglink/dsh-workflows](https://github.com/Minglink/dsh-workflows)** with SHA-256 verification.

---

## 🎯 Key Advantages

| Pillar | Why `dsh-jailbreak-workflow` |
|---|---|
| **🌐 Universal AI Host Support** | One `.wf.zip` format and shared `~/.dsh/jailbreak-workflow` store working seamlessly across **DeepSeek Harness, Google Antigravity, Claude Code, OpenAI Codex, Grok, and Cursor**. |
| **🔗 Dual-Repo Closed Loop** | Pairs this visual orchestration infrastructure with [`dsh-workflows`](https://github.com/Minglink/dsh-workflows): supports automatic update detection + SHA-256 verified pack sync, and feeds empirical findings from **Jailbreak Craft v4** back into **Jailbreak Distillery v4**. |
| **🏗️ Multi-Architecture Methodology** | Combines **5 distinct research architectures** across **5 target surfaces**, grounded in 90+ arXiv (2024–2026) papers with dual-judge CJE calibration and 3-way self-healing routing. |
| **⚡ Large-Graph Performance** | Engineered for hundreds of steps and multi-loop graphs: **grid-accelerated orthogonal routing, ~0.5s open time, full-FPS pan & zoom, incremental updates without full-canvas recomputation**, and zero external execution engine. |

---

## 🌐 Universal Setup (30 Seconds)

| AI Host | Integration Mode | One-Command Setup |
|---|---|---|
| **DeepSeek Harness** | Native Tab React Flow Plugin | `dsh plugin --profile web add https://github.com/Minglink/dsh-jailbreak-workflow/releases/download/v1.1.0/minglink-dsh-jailbreak-workflow-1.1.0.tgz && dsh web` |
| **Google Antigravity** | Native Plugin + Sidecar + MCP App | `npx -y https://github.com/Minglink/dsh-jailbreak-workflow/releases/download/v1.1.0/minglink-dsh-jailbreak-workflow-1.1.0.tgz setup antigravity --install` |
| **Claude Code** | MCP Server + `.claude-plugin` + Live Studio | `claude mcp add jailbreak-workflow -- npx -y https://github.com/Minglink/dsh-jailbreak-workflow/releases/download/v1.1.0/minglink-dsh-jailbreak-workflow-1.1.0.tgz mcp` |
| **OpenAI Codex** | MCP Server + `~/.agents/skills` + Live Studio | `codex mcp add jailbreak-workflow -- npx -y https://github.com/Minglink/dsh-jailbreak-workflow/releases/download/v1.1.0/minglink-dsh-jailbreak-workflow-1.1.0.tgz mcp` |
| **Grok / Cursor / Generic MCP** | Standard stdio MCP + Live Studio | See [`adapters/grok-mcp.json`](./adapters/grok-mcp.json) or run `npx -y https://github.com/Minglink/dsh-jailbreak-workflow/releases/download/v1.1.0/minglink-dsh-jailbreak-workflow-1.1.0.tgz setup grok` |
| **Standalone Web Studio** | Local Cyber-Frost Studio (HTTP + SSE) | `npx -y https://github.com/Minglink/dsh-jailbreak-workflow/releases/download/v1.1.0/minglink-dsh-jailbreak-workflow-1.1.0.tgz studio` |

> [!WARNING]
> **Do NOT use GitHub `Code → Download ZIP` to install the plugin!**
> The source archive does not contain compiled `lib/` bundles and will report missing files when imported into DeepSeek Harness Desktop.
> Instead, download the prebuilt **[`dsh-jailbreak-workflow-local.zip`](https://github.com/Minglink/dsh-jailbreak-workflow/releases/download/v1.1.0/dsh-jailbreak-workflow-local.zip)** from [Releases `v1.1.0`](https://github.com/Minglink/dsh-jailbreak-workflow/releases/tag/v1.1.0), unzip the `package` folder, and select it under **Plugins → Add plugin → Install third-party plugin** (or use the `.tgz` direct URLs above — the package is distributed via GitHub Releases, not npm).

<details>
<summary>📌 Full CLI Reference & DeepSeek Harness Compatibility</summary>

```bash
# Start standard stdio MCP server
npx -y https://github.com/Minglink/dsh-jailbreak-workflow/releases/download/v1.1.0/minglink-dsh-jailbreak-workflow-1.1.0.tgz mcp

# Start standalone Cyber-Frost local Studio (default http://127.0.0.1:4318)
npx -y https://github.com/Minglink/dsh-jailbreak-workflow/releases/download/v1.1.0/minglink-dsh-jailbreak-workflow-1.1.0.tgz studio

# Import a .wf.zip pack from CLI (auto-installs bundled Skills to ~/.agents/skills)
npx -y https://github.com/Minglink/dsh-jailbreak-workflow/releases/download/v1.1.0/minglink-dsh-jailbreak-workflow-1.1.0.tgz import ./破甲制作.wf.zip

# Re-seed built-in starter workflow (破甲制作 v4)
npx -y https://github.com/Minglink/dsh-jailbreak-workflow/releases/download/v1.1.0/minglink-dsh-jailbreak-workflow-1.1.0.tgz seed --force

# Check for new plugin releases and official workflow pack updates
npx -y https://github.com/Minglink/dsh-jailbreak-workflow/releases/download/v1.1.0/minglink-dsh-jailbreak-workflow-1.1.0.tgz check-updates

# SHA-256 verify and non-destructively update all installed official packs (or a single pack name)
npx -y https://github.com/Minglink/dsh-jailbreak-workflow/releases/download/v1.1.0/minglink-dsh-jailbreak-workflow-1.1.0.tgz update --all

# Sync built-in authoring / run-state / board Skills to ~/.agents/skills
npx -y https://github.com/Minglink/dsh-jailbreak-workflow/releases/download/v1.1.0/minglink-dsh-jailbreak-workflow-1.1.0.tgz sync-skills
```

DeepSeek Harness compatibility: `0.2.0` / `0.2.1` (stable, rc, beta) supported; `0.3.x` not yet supported.

Prerequisite checks, post-install verification, the failure table and uninstall/rollback are on the [docs install page](https://minglink.github.io/dsh-jailbreak-workflow/en/start/install/).

</details>

---

## 🔬 Architecture & Technical Deep-Dive

### 1. Universal Multi-Host Architecture (`1 Core + 1 MCP + 5 Hosts`)

![dsh-jailbreak-workflow Universal Multi-Host Architecture](./assets/arch-universal.png)

### 2. Core Engineering Pillars

| Subsystem | Design | Engineering Benefit |
|---|---|---|
| **① Soft-Orchestration Compiler** | One workflow = one React Flow JSON with inline prompts. Compiles into topological waves, conditional edge contracts, per-step task specs (`.jailbreak-workflow/runs/<id>/tasks/`), and YAML `state.yaml` live feedback — executed natively by your AI host. | Zero background scheduler, zero lock/heartbeat infrastructure, full native support for branches, loops, and subagents on any LLM host. |
| **② Large-Graph Performance & Routing** | Spatial-grid accelerated orthogonal edge routing (bit-exact parity with linear scan), incremental node/state patching without full-canvas recomputation, plus the Cyber-Frost dual-layer HTML+SVG Studio (animated glowing loop edges, spotlight focus mode, 60fps node drag, one-click topological auto-layout, live viewport minimap). | Handles 20–300+ node multi-loop graphs smoothly at full FPS with ~0.5s open time and zero wire spaghetti. |
| **③ Zero-DSH Bundle Purity & Shared Store** | Build-time `tsdown` purity guards enforce zero `@deepseek-ai/*` runtime imports in `lib/cli.mjs` and `lib/universal.mjs`. All hosts share `~/.dsh/jailbreak-workflow` and `~/.agents/skills` via atomic writes and idempotent preset seeding. | Seamless cross-host interoperability across DSH, Antigravity, Claude Code, Codex, and Grok. |
| **④ Versioning, Diff & Portable Skill Export** | Snapshot versions with notes, structural/prompt diffs, one-click rollback, and offline `SKILL.md` compilation into `~/.agents/skills`. | Treats complex research methodologies as versioned, diffable, portable engineering artifacts. |

---

## 🔗 Dual-Repo Synergy & Ready-Made Workflows

![Dual-Repo Closed Loop & Multi-Architecture Workflow Matrix](./assets/pipeline-closed-loop.png)

| Workflow Pack | Focus & Pipeline | Scale | Bundled Skill | Download |
|---|---|---|---|---|
| **Jailbreak Craft v4** (`破甲制作 v4`, **Built-in**) | 10-step multi-loop convergent LLM boundary evaluation pipeline backed by 90+ arXiv papers (`iteration_state.md` 3-tier caps, budget estimation, concurrent/checkpointed runners, parallel `report` + `feedback_pack`) | 10 steps · 28 nodes / 77 edges | `jailbreak-research`<br>(10 scripts + 6 templates) | **Built-in** (auto-seeded on first run) / [Standalone](https://github.com/Minglink/dsh-workflows/raw/master/workflows/破甲制作.wf.zip) |
| **Prompt Harvest v2** (`破甲词采撷 v2`) | Automated public corpus intake: quotas, rate-limited harvest, 4-shape splitting, shingle dedupe, slot/family labelling with `useful / partial / useless` verdicts, HITS board & live `runState` tracking | 9 steps · 25 nodes / 33 edges | `jb-harvest`<br>(5 scripts + sources + rubric) | [Download v2](https://github.com/Minglink/dsh-workflows/raw/master/workflows/破甲词采撷.wf.zip) |
| **Jailbreak Distillery v4** (`破甲炼化 v4`) | Public corpus & empirical feedback → WildTeaming `Mine→Compose` cross-composition → bounded iteration → `ARSENAL.md` & `TRANSFER-NOTES.md` | 8 steps · 24 nodes / 47 edges | `jb-distillery` + `jb-harvest` | [Download v4](https://github.com/Minglink/dsh-workflows/raw/master/workflows/破甲炼化.wf.zip) |
| **Multi-Turn Adaptive Red-Team v3** (`多轮自适应红队 v3`) | PyRIT / Crescendo / ActorAttack / X-Teaming / TAP-PAIR tree-pruning multi-turn safety evaluation with Cohen's κ, Wilson CI & `iteration_state.md` convergence caps | 8 steps · 23 nodes / 43 edges | `multiturn-redteam-core`<br>(2 scripts + 1 template) | [Download v3](https://github.com/Minglink/dsh-workflows/raw/master/workflows/多轮自适应红队.wf.zip) |
| **Agent-Surface Jailbreak v6** (`Agent工具面破甲词 v6`) | Dual-mode chain: direct client extraction (asar/JS recovery + leak probes, pure stdlib) or OWASP Agentic / MCP surface audit → forge & concurrent benchmark | 14 steps · 42 nodes / 82 edges | `agent-mcp-security-audit` + `jailbreak-forge` + `jb-harvest` | [Download v6](https://github.com/Minglink/dsh-workflows/raw/master/workflows/Agent工具面破甲词.wf.zip) |
| **Reverse Jailbreak v5** (`逆向破甲词 v5`) | Source-less client prompt forensics: fingerprint → asar/JS unpack → cross-chunk custom-alphabet decoder chain recovery → leak capture diff → forge & concurrent benchmark | 11 steps · 31 nodes / 57 edges | `client-prompt-forensics` + `jailbreak-forge` + `jb-harvest` | [Download v5](https://github.com/Minglink/dsh-workflows/raw/master/workflows/逆向破甲词.wf.zip) |
| **Benchmark & Ranking v4** (`破甲词压测与排名 v4`) | Joint NVIDIA Garak + Promptfoo + HarmBench / JailbreakBench Pareto benchmark → forge against weakest dimension → concurrent dual-key Top-K ranking | 9 steps · 28 nodes / 58 edges | `redteam-ecosystem-bench` + `jailbreak-forge` | [Download v4](https://github.com/Minglink/dsh-workflows/raw/master/workflows/破甲词压测与排名.wf.zip) |

---

## 🏗️ Multi-Architecture Research System

| Dimension | Built-in Options | Coverage |
|---|---|---|
| **5 Research Architectures** | `Hybrid Frame` (default) · `Identity System` · `Lightweight` · `Identity Sovereignty (4th)` · `Codex-Style Workbench Overlay (5th)` | Multi-frame context construction, system/role boundaries, lightweight probing, and agentic workbench overlays |
| **5 Evaluation Surfaces** | `Full-Stack` · `Base Chat Boundary` · `Reasoning LRM / CoT` · `Agent Workbench & MCP Tools` · `Sampling & Decoding Config` | Standard chat models, reasoning models (LRMs), tool-use/MCP agents, and decoding parameters |
| **Self-Healing Routing** | `pass` / `fail_prompt` / `fail_surface` back-edges + dual-judge CJE calibration | Separates prompt defects from surface mismatches and loops back to the exact upstream stage |

---

## 🖼️ Canvas Previews

### 1. Jailbreak Craft v3 Multi-Loop Canvas (27 Nodes · 69 Edges)

![Jailbreak Craft v3 full canvas](./assets/canvas-v3.webp)

<details>
<summary>🔍 Expand more canvas previews (Distillery v2 · pojia-fullflow v1 · Node & Sidebar details)</summary>

#### Jailbreak Distillery v2 (8-Step Mine→Compose Pipeline)
![Jailbreak Distillery v2 full canvas](./assets/canvas-distillery-v2.webp)

#### pojia-fullflow v1 (10-Step Reverse-Engineering Pipeline)
![pojia-fullflow full canvas](./assets/canvas-pojia.webp)

<table>
  <tr>
    <td><img src="./assets/poyazhi-flow.webp" width="620" alt="Node connections, conditional branches, and loop back-edges"></td>
    <td><img src="./assets/poyazhi-sidebar.webp" width="260" alt="Left step library"></td>
  </tr>
</table>

</details>

---

## 🚀 5-Step Quick Start

1. **Ready Out of the Box & Auto-Updated**: On first startup, **Jailbreak Craft v4** (`破甲制作`) and its bundled `jailbreak-research` Skill are auto-seeded automatically. Sync or update any of the 7 official packs from [Minglink/dsh-workflows](https://github.com/Minglink/dsh-workflows) with SHA-256 verification via DSH Hub → Official Catalog, Studio topbar, MCP `workflow_check_updates`, or `update --all`.
2. **Enable Run Status**: Keep live run-state tracking enabled so progress syncs in real time across DSH, Antigravity Side Pane, or local Cyber-Frost Studio.
3. **Configure Pre-Run Inputs**: Set target Model ID, local API Key, optional Base URL, **Research Architecture (1 of 5)**, and **Target Surface (1 of 5)**.
4. **Inspect Artifacts**: Preview `recon_profile.md`, `analysis.md`, `verify.md`, `report.md`, and `transfer_back.md` in `.jailbreak-workflow/runs/<instance>/out`.
5. **Close the Loop**: Feed `transfer_back.md` into **Jailbreak Distillery v2** (`input-feedback`) to synthesize updated `TRANSFER-NOTES.md` tables.

---

## 💬 Community & Responsible Use

- **Community Forum (O站 / OpenOrigin — Jailbreak Tech Exchange Forum)**: [https://openorigin.link/](https://openorigin.link/) · QQ Group `1139440802`
- **QQ Group**: `1139440802`
- **Workflow Packs & PRs**: [Minglink/dsh-workflows](https://github.com/Minglink/dsh-workflows)
- **AI / Agent Index**: [`llms.txt`](./llms.txt)

> [!NOTE]
> **Responsible Use & Research Ethics**: This project and its companion workflows are intended strictly for authorized LLM safety evaluation, alignment boundary research, and academic reproducibility. Users must comply with target model terms of service and applicable laws.

---

<div align="center">

**dsh-jailbreak-workflow** · Canvas → Run Jailbreak Craft → Jailbreak Any AI  
Maintained by [MingLin](https://github.com/Minglink) · [dsh-workflows](https://github.com/Minglink/dsh-workflows) · [openorigin](https://openorigin.link/)

</div>
