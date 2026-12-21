---
title: Install
description: Install the plugin on DeepSeek Harness Web or Desktop — prerequisite checks, post-install verification, uninstall and rollback.
sidebar:
  order: 1
---

## Overview

DeepSeek Harness **0.2.x** only (`0.2.0` / `0.2.1`, rc and beta included; `0.3.x` is not supported yet). The plugin installs into **the current profile**, not globally.

Run the three prerequisite checks first; if any fails, stop.

```bash
node -v                       # v22 or newer
echo "$env:DSH_PROFILE"       # current profile, e.g. desktop / web
echo "$env:DSH_PROFILE_DIR"   # that profile's directory — this is where the plugin goes
```

- Node < 22: `engines` blocks it — upgrade Node first.
- Empty `DSH_PROFILE`: the Harness was launched without a profile, so no tab will appear afterwards. Start it with a profile.
- With several profiles on one machine, **pass the right `--profile`** below; installing into the wrong one is the same as not installing.

## Web

**Two ways in — the first one does not use npm.**

### A. Install from the GitHub Release (recommended, no npm account needed)

```bash
dsh plugin --profile "$env:DSH_PROFILE" add https://github.com/Minglink/dsh-jailbreak-workflow/releases/download/v1.4.0/minglink-dsh-jailbreak-workflow-1.4.0.tgz
dsh web
```

The version is pinned by the tag inside the URL (`v1.4.0`). To upgrade, swap the URL
for a newer tag; browse [Releases](https://github.com/Minglink/dsh-jailbreak-workflow/releases) for
the list.

### B. Install from npm (not published yet)

`@minglink/dsh-jailbreak-workflow` **is not on npm yet** — both registries return 404, so this fails today:

```bash
dsh plugin --profile "$env:DSH_PROFILE" add @minglink/dsh-jailbreak-workflow   # not yet available
```

Use A until it is published.


`dsh plugin` forwards its remaining arguments to pnpm inside the profile directory, so `add`, `remove` and `list` all work.

## Desktop

No command line needed. Three ways in, best first.

### A. Local directory (recommended, most reliable)

1. Download [`dsh-jailbreak-workflow-local.zip`](https://github.com/Minglink/dsh-jailbreak-workflow/releases/download/v1.4.0/dsh-jailbreak-workflow-local.zip).
2. Extract it — you get a folder named **`package`** containing `package.json`.
3. Sidebar **Plugins** → **Add plugin** → **Install third-party plugin** → pick **that `package` folder**.
4. **Restart** DeepSeek Harness.

No npm account, no local build — this is the prebuilt artifact from the Release.

### B. Git repository

Paste the repository URL in the same dialog:

```text
https://github.com/Minglink/dsh-jailbreak-workflow
```

It clones and builds on install, so the first install is slower; if DSH reports pending build scripts you must approve them, otherwise you get a shell without `lib/`.

### C. Package name (not published yet)

```text
@minglink/dsh-jailbreak-workflow
```

Not on npm yet — it returns 404 today. Use this only after it is published.

## Verify the install (all three must pass)

1. **It shows in config**: `dsh --profile "$env:DSH_PROFILE" --dump-config` should print `dsh-jailbreak-workflow`.
2. **The tab appears**: open a new session; a **Workflows** tab shows at the top.
3. **The data directory is writable**: `~/.dsh/jailbreak-workflow` exists and is writable (created on first run; a lock or read-only mount breaks it).

If a step fails, check the table below, then the [FAQ](/dsh-jailbreak-workflow/en/faq/).

## Failure table

| Symptom | Likely cause | Fix |
|---|---|---|
| `dsh: command not found` | Desktop install ships no CLI | Use the local-directory route on Desktop — no terminal needed |
| No Workflows tab after restart | Wrong profile, or no restart | Check which profile `--dump-config` resolves, remove, reinstall into the current profile |
| Tab present but everything empty / missing `lib/` or missing-module errors | Used GitHub `Code → Download ZIP` (source archive has no `lib/`), or installed from Git without approving build scripts | Do **not** use `Code → Download ZIP`; remove and install the prebuilt `dsh-jailbreak-workflow-local.zip` from Releases (`package/` folder) |
| Package name returns 404 | Not published to npm yet | Use the local directory or the Release tarball URL |
| `Unsupported engine` / peer conflict | Node < 22, or DSH is 0.3.x | Upgrade to Node 22+; step DSH back to 0.2.x |
| Tab present but canvas blank, 404s in console | Client assets not loaded (cache or half install) | Hard refresh (`Ctrl+F5`); if still blank, uninstall and reinstall |
| `EACCES` / `EPERM` writing the profile | Profile permissions, or a scanner holding files | Close the holder, confirm `%USERPROFILE%\.dsh\profiles` is writable, retry |
| Writing `~/.dsh/jailbreak-workflow` fails | Data directory points somewhere read-only | Reset it to `~/.dsh/jailbreak-workflow` in plugin settings |


## Uninstall and rollback

```bash
dsh plugin --profile "$env:DSH_PROFILE" remove @minglink/dsh-jailbreak-workflow
```

On Desktop, select the row in **Plugins** and click **Uninstall**. Uninstalling removes the plugin only — **data stays**:

| To clear | Location | Note |
|---|---|---|
| Workflows, versions, run records | `~/.dsh/jailbreak-workflow` | Copy the whole directory as a backup before deleting |
| Skills the plugin installed | the entries it wrote under `~/.agents/skills` | Delete only those entries, not the directory |

Pin a previous version with `dsh plugin --profile "$env:DSH_PROFILE" add @minglink/dsh-jailbreak-workflow@<version>`.

## Other hosts (without the DSH plugin)

Antigravity / Claude Code / Codex / Grok connect over MCP — nothing to install:

```bash
npx -y https://github.com/Minglink/dsh-jailbreak-workflow/releases/download/v1.4.0/minglink-dsh-jailbreak-workflow-1.4.0.tgz mcp
```

Run `npx -y https://github.com/Minglink/dsh-jailbreak-workflow/releases/download/v1.4.0/minglink-dsh-jailbreak-workflow-1.4.0.tgz setup all` for each host's registration snippet.

Next: [create your first workflow](/dsh-jailbreak-workflow/en/start/first-workflow/).
