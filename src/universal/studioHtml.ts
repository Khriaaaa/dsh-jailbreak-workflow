/**
 * Flagship Pro-Grade Visual Workflow Studio (`jailbreak-workflow`).
 *
 * Features:
 * - Obsidian Cyber-Dark & Antigravity Frost-Light themes with ambient radial backdrop & dual-scale micro-grid
 * - Dual-layer React-Flow-style renderer: animated glowing SVG port-routed edges + frosted glass HTML node cards
 * - Real 60fps node dragging with live edge re-routing + one-click topological Auto-Layout
 * - Spotlight focus mode on click/hover, animated loop back-edges (`pass` / `fail_prompt` / `fail_surface`)
 * - Interactive Minimap with live viewport frame, keyboard shortcuts (`F`, `/`, `L`, `T`, `Esc`),
 *   and rich Markdown-rendered Node Inspector with smooth camera jump-to-node.
 *
 * Zero external CDN links — passes strict Antigravity Sidecar & MCP App CSP rules out of the box.
 *
 * @module @minglink/dsh-jailbreak-workflow/universal/studioHtml
 */

export interface StudioHtmlOptions {
  /** Base HTTP URL when embedded in an MCP App or opened from a server. */
  studioUrl?: string
  /** Initial workflow name to highlight. */
  initialWorkflow?: string
  /** Mode hint: `'web'` uses `/api/*` directly; `'mcp-app'` listens to postMessage + optional HTTP. */
  mode?: 'web' | 'mcp-app'
  /** Optional pre-hydrated state for instant first-frame rendering in MCP Apps. */
  initialData?: {
    workflows?: unknown[]
    runs?: unknown[]
    workflow?: string | null
    document?: unknown
  }
}

export function renderStudioHtml(options: StudioHtmlOptions = {}): string {
  const mode = options.mode ?? 'web'
  const studioUrl = options.studioUrl ?? ''
  const initialWorkflow = options.initialWorkflow ?? ''
  const initialData = options.initialData ?? null

  return `<!doctype html>
<html lang="zh-CN" data-theme="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>jailbreak-workflow · Visual Studio</title>
<style>
  :root, [data-theme="dark"] {
    --bg: #070a12;
    --bg-glow-1: rgba(56, 189, 248, 0.11);
    --bg-glow-2: rgba(139, 92, 246, 0.09);
    --bg-dot: rgba(148, 163, 184, 0.18);
    --bg-grid: rgba(148, 163, 184, 0.045);
    --panel: rgba(13, 18, 30, 0.86);
    --panel-solid: #0d121e;
    --card: rgba(20, 27, 43, 0.92);
    --card-hover: rgba(26, 36, 57, 0.96);
    --card-inner: rgba(255, 255, 255, 0.06);
    --card-elev: 0 12px 32px rgba(0, 0, 0, 0.48), 0 2px 6px rgba(0, 0, 0, 0.36);
    --border: rgba(148, 163, 184, 0.14);
    --border-strong: rgba(148, 163, 184, 0.28);
    --text: #f1f5fb;
    --text-2: #a5b4cb;
    --muted: #64748b;
    --accent: #38bdf8;
    --accent-2: #818cf8;
    --accent-soft: rgba(56, 189, 248, 0.14);
    --accent-glow: 0 0 0 1.5px rgba(56, 189, 248, 0.7), 0 0 28px rgba(56, 189, 248, 0.24), 0 14px 36px rgba(0, 0, 0, 0.5);
    --ok: #22c55e;
    --ok-soft: rgba(34, 197, 94, 0.15);
    --warn: #f59e0b;
    --warn-soft: rgba(245, 158, 11, 0.16);
    --bad: #fb7185;
    --bad-soft: rgba(244, 63, 94, 0.17);
    --res: #a78bfa;
    --res-soft: rgba(167, 139, 250, 0.15);
    --inp: #34d399;
    --inp-soft: rgba(52, 211, 153, 0.15);
    --code-bg: rgba(7, 10, 18, 0.78);
    --font: 'Inter', system-ui, -apple-system, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif;
    --mono: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  }
  [data-theme="light"] {
    --bg: #eef3fa;
    --bg-glow-1: rgba(14, 165, 233, 0.09);
    --bg-glow-2: rgba(124, 58, 237, 0.07);
    --bg-dot: rgba(15, 23, 42, 0.13);
    --bg-grid: rgba(15, 23, 42, 0.04);
    --panel: rgba(255, 255, 255, 0.88);
    --panel-solid: #ffffff;
    --card: rgba(255, 255, 255, 0.95);
    --card-hover: #ffffff;
    --card-inner: rgba(255, 255, 255, 0.9);
    --card-elev: 0 10px 26px rgba(15, 23, 42, 0.08), 0 1px 3px rgba(15, 23, 42, 0.06);
    --border: rgba(15, 23, 42, 0.1);
    --border-strong: rgba(15, 23, 42, 0.22);
    --text: #0f172a;
    --text-2: #334155;
    --muted: #64748b;
    --accent: #0284c7;
    --accent-2: #6366f1;
    --accent-soft: rgba(2, 132, 199, 0.1);
    --accent-glow: 0 0 0 1.5px rgba(2, 132, 199, 0.65), 0 10px 28px rgba(2, 132, 199, 0.18);
    --ok: #16a34a;
    --ok-soft: rgba(22, 163, 74, 0.12);
    --warn: #d97706;
    --warn-soft: rgba(217, 119, 6, 0.12);
    --bad: #e11d48;
    --bad-soft: rgba(225, 29, 72, 0.12);
    --res: #7c3aed;
    --res-soft: rgba(124, 58, 237, 0.1);
    --inp: #059669;
    --inp-soft: rgba(5, 150, 105, 0.1);
    --code-bg: #f1f5f9;
  }

  * { box-sizing: border-box; }
  html, body {
    margin: 0; padding: 0; height: 100%; overflow: hidden;
    background: var(--bg); color: var(--text); font-family: var(--font); font-size: 13px;
    -webkit-font-smoothing: antialiased;
  }
  ::-webkit-scrollbar { width: 6px; height: 6px; }
  ::-webkit-scrollbar-track { background: transparent; }
  ::-webkit-scrollbar-thumb { background: var(--border-strong); border-radius: 99px; }

  @keyframes edgeFlow {
    from { stroke-dashoffset: 24; }
    to { stroke-dashoffset: 0; }
  }
  @keyframes pulseRing {
    0%, 100% { box-shadow: 0 0 0 0 rgba(56, 189, 248, 0.55); }
    50% { box-shadow: 0 0 0 5px rgba(56, 189, 248, 0); }
  }
  .edge-animated { animation: edgeFlow 1.3s linear infinite; }

  .app {
    display: grid;
    grid-template-rows: 52px 1fr;
    grid-template-columns: 232px 1fr 348px;
    height: 100vh; width: 100vw;
    transition: grid-template-columns 0.18s ease;
  }
  .app.no-left { grid-template-columns: 0px 1fr 348px; }
  .app.no-right { grid-template-columns: 232px 1fr 0px; }
  .app.no-left.no-right { grid-template-columns: 0px 1fr 0px; }
  @media (max-width: 960px) {
    .app { grid-template-columns: 0px 1fr 310px; }
  }
  @media (max-width: 640px) {
    .app { grid-template-columns: 0px 1fr 0px; }
  }

  /* Topbar */
  .topbar {
    grid-column: 1 / -1;
    display: flex; align-items: center; justify-content: space-between; gap: 10px;
    padding: 0 14px; background: var(--panel); border-bottom: 1px solid var(--border);
    backdrop-filter: blur(16px); z-index: 30;
  }
  .tb-left, .tb-center, .tb-right { display: flex; align-items: center; gap: 7px; min-width: 0; }
  .brand-badge {
    display: inline-flex; align-items: center; gap: 8px; padding: 3px 10px 3px 4px;
    border-radius: 10px; background: var(--card); border: 1px solid var(--border);
  }
  .logo-orb {
    width: 24px; height: 24px; border-radius: 7px; display: grid; place-items: center;
    background: linear-gradient(135deg, #0ea5e9, #6366f1 60%, #a855f7);
    color: #fff; font-weight: 800; font-size: 12px;
    box-shadow: 0 0 14px rgba(56, 189, 248, 0.45);
  }
  .brand-title {
    font-weight: 800; font-size: 13px; letter-spacing: -0.02em; white-space: nowrap;
    background: linear-gradient(90deg, var(--text), var(--accent));
    -webkit-background-clip: text; -webkit-text-fill-color: transparent;
  }
  .wf-select {
    background: var(--card); color: var(--text); border: 1px solid var(--border-strong);
    border-radius: 9px; padding: 5px 10px; font-size: 12.5px; font-weight: 600;
    max-width: 190px; cursor: pointer; outline: none;
  }
  .wf-select:focus { border-color: var(--accent); box-shadow: 0 0 0 2px var(--accent-soft); }

  .search-wrap { position: relative; display: flex; align-items: center; }
  .search-box {
    background: var(--card); border: 1px solid var(--border); border-radius: 9px;
    padding: 5px 10px 5px 26px; color: var(--text); font-size: 12px; width: 158px;
    outline: none; transition: all 0.16s ease;
  }
  .search-box:focus { border-color: var(--accent); width: 204px; box-shadow: 0 0 0 2px var(--accent-soft); }
  .search-box::placeholder { color: var(--muted); }
  .search-ico { position: absolute; left: 8px; font-size: 11px; color: var(--muted); pointer-events: none; }

  .btn {
    border: 1px solid var(--border); background: var(--card); color: var(--text-2);
    padding: 5px 10px; border-radius: 9px; cursor: pointer; font-size: 12px; font-weight: 550;
    display: inline-flex; align-items: center; gap: 5px; white-space: nowrap; transition: all 0.14s ease;
  }
  .btn:hover { border-color: var(--border-strong); color: var(--text); background: var(--card-hover); transform: translateY(-0.5px); }
  .btn:active { transform: translateY(0); }
  .btn.active { border-color: var(--accent); color: var(--accent); background: var(--accent-soft); }
  .btn.primary {
    background: linear-gradient(135deg, #0284c7, #4f46e5); border-color: rgba(255,255,255,0.14);
    color: #ffffff; font-weight: 650; box-shadow: 0 4px 14px rgba(56, 189, 248, 0.28);
  }
  .btn.primary:hover { filter: brightness(1.1); box-shadow: 0 6px 18px rgba(56, 189, 248, 0.4); }
  .btn.icon-only { padding: 5px 8px; }

  /* Sidebars */
  .sidebar, .inspector {
    background: var(--panel); backdrop-filter: blur(16px);
    overflow-y: auto; overflow-x: hidden;
    display: flex; flex-direction: column; gap: 14px; z-index: 20;
  }
  .sidebar { border-right: 1px solid var(--border); padding: 12px 10px; }
  .inspector { border-left: 1px solid var(--border); padding: 14px; }
  .app.no-left .sidebar, .app.no-right .inspector { padding: 0; border: none; overflow: hidden; }

  .sec-head {
    font-size: 10.5px; text-transform: uppercase; letter-spacing: 0.08em;
    color: var(--muted); font-weight: 700; display: flex; align-items: center; justify-content: space-between;
    margin-bottom: 6px; padding: 0 3px;
  }
  .list { display: flex; flex-direction: column; gap: 4px; }
  .list-item {
    padding: 8px 10px; border-radius: 10px; border: 1px solid transparent; cursor: pointer;
    display: flex; align-items: center; justify-content: space-between; gap: 8px;
    transition: all 0.14s ease; color: var(--text-2);
  }
  .list-item:hover { background: var(--accent-soft); color: var(--text); }
  .list-item.active {
    background: linear-gradient(135deg, rgba(56, 189, 248, 0.16), rgba(99, 102, 241, 0.12));
    border-color: rgba(56, 189, 248, 0.42); color: var(--text); font-weight: 650;
  }
  .list-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .count-pill {
    font-size: 10.5px; padding: 1px 7px; border-radius: 999px; font-variant-numeric: tabular-nums;
    background: rgba(148, 163, 184, 0.14); color: var(--muted); font-weight: 700; flex-shrink: 0;
  }

  /* Canvas Stage with ambient cyber-frost glow & dual-scale grid */
  .stage-wrap {
    position: relative; overflow: hidden; user-select: none;
    background-color: var(--bg);
    background-image:
      radial-gradient(ellipse 65% 48% at 50% 8%, var(--bg-glow-1), transparent 70%),
      radial-gradient(ellipse 50% 45% at 88% 85%, var(--bg-glow-2), transparent 70%),
      linear-gradient(to right, var(--bg-grid) 1px, transparent 1px),
      linear-gradient(to bottom, var(--bg-grid) 1px, transparent 1px),
      radial-gradient(var(--bg-dot) 1.15px, transparent 1.15px);
    background-size: 100% 100%, 100% 100%, 120px 120px, 120px 120px, 24px 24px;
    cursor: grab;
  }
  .stage-wrap.dragging { cursor: grabbing; }
  .world {
    position: absolute; top: 0; left: 0; transform-origin: 0 0;
    will-change: transform;
  }
  svg.edges-layer {
    position: absolute; top: 0; left: 0; overflow: visible; pointer-events: none;
  }
  .nodes-layer { position: absolute; top: 0; left: 0; }

  /* Pro Frosted Glass Node Cards */
  .node-card {
    position: absolute; width: 258px; border-radius: 14px;
    background: var(--card);
    background-image: linear-gradient(180deg, color-mix(in srgb, var(--node-color, var(--accent)) 11%, transparent) 0%, transparent 48px);
    border: 1px solid var(--border);
    box-shadow: inset 0 1px 0 var(--card-inner), var(--card-elev);
    backdrop-filter: blur(12px);
    cursor: grab;
    transition: border-color 0.16s ease, box-shadow 0.16s ease, opacity 0.2s ease, filter 0.2s ease;
    overflow: visible;
  }
  .node-card:hover {
    border-color: color-mix(in srgb, var(--node-color, var(--accent)) 65%, var(--border-strong));
    background-color: var(--card-hover);
    box-shadow: inset 0 1px 0 var(--card-inner), 0 0 22px color-mix(in srgb, var(--node-color, var(--accent)) 22%, transparent), var(--card-elev);
    z-index: 9;
  }
  .node-card.dragging-node { cursor: grabbing; z-index: 20; transition: none; }
  .node-card.selected {
    border-color: var(--node-color, var(--accent));
    box-shadow: inset 0 1px 0 var(--card-inner), var(--accent-glow);
    z-index: 14;
  }
  .node-card.dimmed { opacity: 0.24; filter: saturate(0.35); }
  .node-card.search-hit { border-color: var(--warn); box-shadow: 0 0 0 2px rgba(245, 158, 11, 0.55), 0 0 24px rgba(245, 158, 11, 0.28); }
  .node-card.type-wfInput { width: 236px; --node-color: var(--inp); }
  .node-card.type-wfResource { width: 240px; --node-color: var(--res); }

  .node-accent {
    height: 3.5px; border-radius: 14px 14px 0 0; width: 100%;
    background: linear-gradient(90deg, var(--node-color, var(--accent)), color-mix(in srgb, var(--node-color, var(--accent)) 45%, #fff));
  }
  .node-body { padding: 10px 13px 12px; display: flex; flex-direction: column; gap: 7px; }
  .node-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 7px; }
  .node-title-row { display: flex; align-items: center; gap: 8px; min-width: 0; }
  .node-icon {
    width: 24px; height: 24px; border-radius: 8px; display: grid; place-items: center;
    font-size: 12.5px; flex-shrink: 0;
    background: color-mix(in srgb, var(--node-color, var(--accent)) 18%, transparent);
    border: 1px solid color-mix(in srgb, var(--node-color, var(--accent)) 32%, transparent);
    color: var(--node-color, var(--accent));
  }
  .node-title {
    font-weight: 700; font-size: 13px; line-height: 1.32; color: var(--text);
    display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
  }
  .node-kind-badge {
    font-size: 9.5px; font-weight: 750; letter-spacing: 0.05em; text-transform: uppercase;
    padding: 2px 6px; border-radius: 6px; flex-shrink: 0;
    background: color-mix(in srgb, var(--node-color, var(--accent)) 16%, transparent);
    color: var(--node-color, var(--accent));
  }
  .node-desc {
    font-size: 11.4px; line-height: 1.48; color: var(--text-2);
    display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
  }
  .node-chips { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 1px; }
  .chip {
    font-size: 10px; padding: 2px 6px; border-radius: 6px; font-family: var(--mono);
    background: rgba(148, 163, 184, 0.12); border: 1px solid rgba(148, 163, 184, 0.12);
    color: var(--text-2); max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  .chip.req { background: var(--bad-soft); border-color: rgba(244,63,94,0.3); color: var(--bad); font-family: var(--font); font-weight: 700; }
  .chip.skill { background: var(--res-soft); border-color: rgba(167,139,250,0.3); color: var(--res); }
  .chip.st-done { background: var(--ok-soft); color: var(--ok); font-family: var(--font); font-weight: 700; }
  .chip.st-running { background: var(--accent-soft); color: var(--accent); font-family: var(--font); font-weight: 700; animation: pulseRing 1.6s infinite; }
  .chip.st-failed { background: var(--bad-soft); color: var(--bad); font-family: var(--font); font-weight: 700; }
  .chip.st-waiting { background: var(--warn-soft); color: var(--warn); font-family: var(--font); font-weight: 700; }

  /* Connection Ports */
  .port {
    position: absolute; width: 10px; height: 10px; border-radius: 50%;
    background: var(--panel-solid); border: 2px solid var(--node-color, var(--accent));
    top: 50%; transform: translateY(-50%); pointer-events: none;
    box-shadow: 0 0 0 2px var(--bg);
    transition: transform 0.15s ease, box-shadow 0.15s ease;
  }
  .port.in { left: -5.5px; }
  .port.out { right: -5.5px; }
  .node-card:hover .port, .node-card.selected .port {
    transform: translateY(-50%) scale(1.22);
    box-shadow: 0 0 10px var(--node-color, var(--accent));
  }

  /* Floating Legend & Filter Bar */
  .legend {
    position: absolute; left: 14px; top: 14px; display: flex; align-items: center; gap: 6px;
    background: var(--panel); border: 1px solid var(--border); padding: 5px 8px; border-radius: 12px;
    font-size: 11px; color: var(--text-2); backdrop-filter: blur(14px); box-shadow: var(--card-elev); z-index: 15;
  }
  .leg-pill {
    display: inline-flex; align-items: center; gap: 5px; padding: 3px 8px; border-radius: 8px;
    cursor: pointer; transition: all 0.12s ease; border: 1px solid transparent;
  }
  .leg-pill:hover { background: var(--accent-soft); color: var(--text); }
  .leg-pill.active { background: var(--accent-soft); border-color: rgba(56,189,248,0.4); color: var(--accent); font-weight: 650; }
  .leg-dot { width: 7.5px; height: 7.5px; border-radius: 50%; }

  /* Bottom Floating HUD */
  .canvas-hud {
    position: absolute; left: 14px; bottom: 14px; display: flex; align-items: center; gap: 5px;
    background: var(--panel); border: 1px solid var(--border); padding: 6px 9px; border-radius: 12px;
    backdrop-filter: blur(14px); box-shadow: var(--card-elev); z-index: 15;
  }
  .hud-sep { width: 1px; height: 16px; background: var(--border); margin: 0 2px; }
  .hud-meta { font-size: 11.5px; color: var(--muted); padding: 0 5px; font-weight: 600; font-variant-numeric: tabular-nums; }

  /* Minimap with Live Viewport Rect */
  .minimap {
    position: absolute; right: 14px; bottom: 14px; width: 184px; height: 118px;
    background: var(--panel); border: 1px solid var(--border-strong); border-radius: 12px;
    overflow: hidden; box-shadow: var(--card-elev); backdrop-filter: blur(12px); z-index: 15; cursor: pointer;
  }
  .minimap svg { width: 100%; height: 100%; display: block; }

  /* Rich Inspector */
  .insp-card {
    background: var(--card); border: 1px solid var(--border); border-radius: 12px;
    padding: 12px 13px; display: flex; flex-direction: column; gap: 8px;
    box-shadow: inset 0 1px 0 var(--card-inner);
  }
  .insp-title { font-size: 14.5px; font-weight: 750; line-height: 1.35; }
  .insp-sub { font-size: 11.2px; color: var(--muted); font-family: var(--mono); }
  .md-box {
    padding: 11px 12px; border-radius: 10px; background: var(--code-bg); border: 1px solid var(--border);
    font-size: 12px; line-height: 1.62; color: var(--text); max-height: 44vh; overflow-y: auto;
  }
  .md-box h4 { margin: 8px 0 4px; font-size: 12.5px; color: var(--accent); }
  .md-box p { margin: 0 0 6px; }
  .md-box ul { margin: 4px 0 6px; padding-left: 16px; }
  .md-box code {
    font-family: var(--mono); font-size: 11px; padding: 1px 5px; border-radius: 5px;
    background: rgba(148, 163, 184, 0.16); color: var(--accent);
  }
  .pre-box {
    margin: 0; padding: 10px 11px; border-radius: 10px; background: var(--code-bg);
    border: 1px solid var(--border); font-family: var(--mono); font-size: 11.3px;
    line-height: 1.55; white-space: pre-wrap; word-break: break-word;
    max-height: 46vh; overflow-y: auto; color: var(--text);
  }
  .rel-edge {
    padding: 8px 10px; border-radius: 9px; background: var(--code-bg); border: 1px solid var(--border);
    cursor: pointer; display: flex; flex-direction: column; gap: 4px; font-size: 11.8px;
    transition: all 0.13s ease;
  }
  .rel-edge:hover { border-color: var(--accent); transform: translateX(2px); }
  .when-tag {
    display: inline-block; font-size: 10px; font-weight: 750; padding: 1px 7px; border-radius: 999px;
    background: var(--warn-soft); color: var(--warn); width: fit-content;
  }
  .when-tag.pass { background: var(--ok-soft); color: var(--ok); }
  .when-tag.fail { background: var(--bad-soft); color: var(--bad); }

  .kbd-row { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 4px; font-size: 11px; color: var(--muted); }
  kbd {
    font-family: var(--mono); font-size: 10px; padding: 1px 5px; border-radius: 5px;
    background: var(--code-bg); border: 1px solid var(--border-strong); color: var(--text-2);
  }
  .empty-state { padding: 28px 14px; text-align: center; color: var(--muted); line-height: 1.65; }
  .toast {
    position: fixed; right: 18px; top: 64px; background: var(--panel-solid);
    border: 1px solid var(--accent); color: var(--text); padding: 9px 14px; border-radius: 10px;
    font-size: 12.5px; font-weight: 600; box-shadow: var(--accent-glow);
    display: none; z-index: 99;
  }
  .btn.has-update {
    border-color: var(--warn); background: var(--warn-soft); color: var(--warn);
    box-shadow: 0 0 14px rgba(245, 158, 11, 0.25);
  }
  .upd-backdrop {
    position: fixed; inset: 0; background: rgba(2, 6, 16, 0.62); backdrop-filter: blur(8px);
    display: none; align-items: center; justify-content: center; z-index: 120; padding: 20px;
  }
  .upd-backdrop.open { display: flex; }
  .upd-modal {
    width: min(680px, 96vw); max-height: 82vh; overflow: hidden; display: flex; flex-direction: column;
    background: var(--panel-solid); border: 1px solid var(--border-strong); border-radius: 16px;
    box-shadow: 0 24px 64px rgba(0, 0, 0, 0.6);
  }
  .upd-head {
    display: flex; align-items: center; justify-content: space-between; gap: 10px;
    padding: 14px 18px; border-bottom: 1px solid var(--border);
  }
  .upd-head h3 { margin: 0; font-size: 14.5px; font-weight: 700; }
  .upd-body { padding: 14px 18px 18px; overflow-y: auto; display: flex; flex-direction: column; gap: 12px; }
  .upd-card {
    padding: 12px 14px; border-radius: 12px; background: var(--card); border: 1px solid var(--border);
    display: flex; align-items: center; justify-content: space-between; gap: 12px;
  }
  .upd-meta { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
  .upd-title { font-size: 13px; font-weight: 700; display: flex; align-items: center; gap: 7px; flex-wrap: wrap; }
  .upd-desc { font-size: 11.5px; color: var(--text-2); line-height: 1.45; }
  .upd-pill {
    font-size: 10.5px; font-weight: 700; padding: 1px 7px; border-radius: 999px;
    background: var(--code-bg); color: var(--text-2); border: 1px solid var(--border);
  }
  .upd-pill.ok { background: var(--ok-soft); color: var(--ok); border-color: transparent; }
  .upd-pill.warn { background: var(--warn-soft); color: var(--warn); border-color: transparent; }
  .upd-actions { display: flex; align-items: center; gap: 6px; flex: none; }
</style>
</head>
<body>
<div class="app" id="app">
  <header class="topbar">
    <div class="tb-left">
      <button class="btn icon-only" id="btn-left" title="切换工作流列表">☰</button>
      <div class="brand-badge">
        <div class="logo-orb">⚡</div>
        <span class="brand-title">jailbreak-workflow</span>
      </div>
      <select class="wf-select" id="wf-select"></select>
    </div>
    <div class="tb-center">
      <div class="search-wrap">
        <span class="search-ico">🔍</span>
        <input class="search-box" id="search-box" type="search" placeholder="搜索节点 (按 / 聚焦)">
      </div>
      <button class="btn" id="btn-aux-wires" title="显示或隐藏输入/资源连线">全部连线</button>
      <button class="btn" id="btn-layout" title="按拓扑层级一键整理布局 (快捷键 L)">✦ 整理布局</button>
    </div>
    <div class="tb-right">
      <button class="btn" id="btn-updates" title="检查插件版本与工作流库更新">v1.4.0</button>
      <button class="btn icon-only" id="btn-theme" title="切换深色 / 浅色主题 (快捷键 T)">🌗</button>
      <button class="btn primary" id="btn-plan">⚡ 编译计划</button>
      <button class="btn icon-only" id="btn-refresh" title="刷新数据">↻</button>
      <button class="btn icon-only" id="btn-right" title="切换右侧详情栏">◧</button>
    </div>
  </header>

  <aside class="sidebar">
    <div>
      <div class="sec-head"><span>工作流库</span><span id="wf-count">0</span></div>
      <div class="list" id="wf-list"><div class="empty-state">加载中…</div></div>
    </div>
    <div>
      <div class="sec-head"><span>运行记录</span><span id="run-count">0</span></div>
      <div class="list" id="run-list"></div>
    </div>
  </aside>

  <main class="stage-wrap" id="stage">
    <div class="legend" id="legend">
      <span class="leg-pill active" data-filter="all">全部</span>
      <span class="leg-pill" data-filter="wfNode"><span class="leg-dot" style="background:#38bdf8"></span>步骤 <strong id="cnt-step">0</strong></span>
      <span class="leg-pill" data-filter="wfInput"><span class="leg-dot" style="background:#34d399"></span>输入 <strong id="cnt-inp">0</strong></span>
      <span class="leg-pill" data-filter="wfResource"><span class="leg-dot" style="background:#a78bfa"></span>资源 <strong id="cnt-res">0</strong></span>
      <span class="leg-pill" style="cursor:default;opacity:.85"><span class="leg-dot" style="background:#fb7185"></span>回边 <strong id="cnt-cond">0</strong></span>
    </div>

    <div class="world" id="world">
      <svg class="edges-layer" id="edges-svg"></svg>
      <div class="nodes-layer" id="nodes-layer"></div>
    </div>

    <div class="canvas-hud">
      <button class="btn icon-only" id="btn-zoom-out" title="缩小">−</button>
      <span class="hud-meta" id="zoom-pct">100%</span>
      <button class="btn icon-only" id="btn-zoom-in" title="放大">+</button>
      <div class="hud-sep"></div>
      <button class="btn" id="btn-fit" title="适应画布 (快捷键 F)">适应画布</button>
      <div class="hud-sep"></div>
      <span class="hud-meta" id="hud-stats">拖拽节点可微调 · 滚轮缩放</span>
    </div>

    <div class="minimap" id="minimap" title="点击适应全图"><svg id="minimap-svg"></svg></div>
  </main>

  <aside class="inspector" id="inspector">
    <div class="sec-head"><span>工作流概览</span></div>
    <div class="empty-state">加载中…</div>
  </aside>
</div>
<div class="toast" id="toast"></div>
<div class="upd-backdrop" id="upd-backdrop">
  <div class="upd-modal" role="dialog" aria-label="版本与工作流库">
    <div class="upd-head">
      <h3>⚡ 版本与工作流库</h3>
      <div class="upd-actions">
        <button class="btn" id="btn-upd-force">↻ 立即检查</button>
        <button class="btn icon-only" id="btn-upd-close" title="关闭">✕</button>
      </div>
    </div>
    <div class="upd-body" id="upd-body"><div class="empty-state">正在检查更新…</div></div>
  </div>
</div>

<script>
(() => {
  const MODE = ${JSON.stringify(mode)};
  const STUDIO_URL = ${JSON.stringify(studioUrl)};
  const INITIAL_WF = ${JSON.stringify(initialWorkflow)};
  const INITIAL_DATA = ${JSON.stringify(initialData)};

  const COLOR_MAP = {
    slate: '#64748b', blue: '#3b82f6', sky: '#38bdf8', cyan: '#06b6d4',
    indigo: '#6366f1', violet: '#8b5cf6', purple: '#a855f7', pink: '#ec4899',
    rose: '#f43f5e', red: '#ef4444', orange: '#f97316', amber: '#f59e0b',
    yellow: '#eab308', lime: '#84cc16', green: '#22c55e', emerald: '#10b981', teal: '#14b8a6'
  };

  const ICON_MAP = {
    globe: '🌐', flask: '🧪', cpu: '🧠', shield: '🛡️', sparkles: '✨',
    search: '🔍', target: '🎯', code: '💻', file: '📄', terminal: '⌨️',
    check: '✅', book: '📚', layers: '🗂️', zap: '⚡', wrench: '🔧',
    compass: '🧭', lock: '🔐', bug: '🐞', chart: '📊', rocket: '🚀'
  };

  const state = {
    workflows: [],
    runs: [],
    currentWorkflow: INITIAL_WF || null,
    doc: null,
    runState: null,
    selectedId: null,
    hoveredId: null,
    filterType: 'all',
    showAuxWires: false,
    rawPromptMode: false,
    search: '',
    tx: 40, ty: 40, scale: 0.78,
    nodeDims: new Map(),
    updates: null,
    installingPack: null,
  };

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const toast = (msg) => {
    const el = $('toast');
    el.textContent = msg;
    el.style.display = 'block';
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { el.style.display = 'none'; }, 2400);
  };

  const apiBase = () => MODE === 'web' ? '' : STUDIO_URL;

  async function apiGet(path) {
    const base = apiBase();
    if (!base && MODE === 'mcp-app') return null;
    const res = await fetch(base + path);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return res.json();
  }

  async function apiPost(path, body) {
    const base = apiBase();
    if (!base && MODE === 'mcp-app') return null;
    const res = await fetch(base + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return res.json();
  }

  let savePosTimer = 0;
  function scheduleSavePositions() {
    if (!state.currentWorkflow || !state.doc?.nodes?.length) return;
    if (MODE !== 'web' && !STUDIO_URL) return;
    clearTimeout(savePosTimer);
    savePosTimer = setTimeout(() => {
      const positions = {};
      for (const node of state.doc.nodes) {
        if (node.position && Number.isFinite(node.position.x) && Number.isFinite(node.position.y)) {
          positions[node.id] = { x: Math.round(node.position.x), y: Math.round(node.position.y) };
        }
      }
      apiPost('/api/wf-positions', { workflow: state.currentWorkflow, positions }).catch(() => {});
    }, 280);
  }

  function renderSimpleMarkdown(md) {
    const lines = esc(md || '').split(/\\r?\\n/);
    let html = '', inList = false;
    const inline = (s) => s
      .replace(/\`([^\`]+)\`/g, '<code>$1</code>')
      .replace(/\\*\\*([^*]+)\\*\\*/g, '<strong>$1</strong>');
    for (const raw of lines) {
      const line = raw.trim();
      if (!line) {
        if (inList) { html += '</ul>'; inList = false; }
        continue;
      }
      if (/^#{1,4}\\s+/.test(line)) {
        if (inList) { html += '</ul>'; inList = false; }
        html += '<h4>' + inline(line.replace(/^#{1,4}\\s+/, '')) + '</h4>';
      } else if (/^[-*]\\s+/.test(line) || /^\\d+\\.\\s+/.test(line)) {
        if (!inList) { html += '<ul>'; inList = true; }
        html += '<li>' + inline(line.replace(/^(?:[-*]|\\d+\\.)\\s+/, '')) + '</li>';
      } else {
        if (inList) { html += '</ul>'; inList = false; }
        html += '<p>' + inline(line) + '</p>';
      }
    }
    if (inList) html += '</ul>';
    return html || '<p style="color:var(--muted)">(空)</p>';
  }

  function nodeKind(n) {
    if (n.type === 'wfInput' || n.type === 'input') return 'wfInput';
    if (n.type === 'wfResource' || n.type === 'resource') return 'wfResource';
    return 'wfNode';
  }

  function nodeColor(n) {
    const k = nodeKind(n);
    if (k === 'wfInput') return '#34d399';
    if (k === 'wfResource') return '#a78bfa';
    const c = n.data?.color;
    return (c && COLOR_MAP[c]) || '#38bdf8';
  }

  function nodeIcon(n) {
    const k = nodeKind(n);
    if (k === 'wfInput') return '📝';
    if (k === 'wfResource') {
      const first = n.data?.items?.[0]?.kind;
      if (first === 'skill') return '🧩';
      if (first === 'memory') return '🧠';
      if (first === 'folder') return '📁';
      if (first === 'url') return '🔗';
      return '📎';
    }
    return ICON_MAP[n.data?.icon] || '⚡';
  }

  function nodeTitle(n) {
    const k = nodeKind(n);
    if (k === 'wfInput') return n.data?.question || n.data?.label || n.id;
    return n.data?.label || n.id;
  }

  function edgeWhen(e) { return e.data?.when || e.data?.condition || e.label || ''; }

  function isStepEdge(e, byId) {
    const s = byId.get(e.source), t = byId.get(e.target);
    return s && t && nodeKind(s) === 'wfNode' && nodeKind(t) === 'wfNode';
  }

  let overlayRaf = 0;
  let overlayNeedMeasure = false;
  let overlayNeedMinimap = false;
  function scheduleOverlayRender(opts = {}) {
    if (!opts.skipMeasure) overlayNeedMeasure = true;
    if (opts.minimap) overlayNeedMinimap = true;
    if (overlayRaf) return;
    overlayRaf = requestAnimationFrame(() => {
      overlayRaf = 0;
      const needMeasure = overlayNeedMeasure;
      const needMinimap = overlayNeedMinimap;
      overlayNeedMeasure = false;
      overlayNeedMinimap = false;
      renderEdges(!needMeasure);
      if (needMinimap) renderMinimap();
    });
  }

  let minimapRaf = 0;
  function scheduleMinimap() {
    if (minimapRaf) return;
    minimapRaf = requestAnimationFrame(() => {
      minimapRaf = 0;
      renderMinimap();
    });
  }

  function applyTransform() {
    $('world').style.transform = \`translate(\${state.tx}px, \${state.ty}px) scale(\${state.scale})\`;
    $('zoom-pct').textContent = Math.round(state.scale * 100) + '%';
    scheduleMinimap();
  }

  function measureNodes() {
    state.nodeDims.clear();
    for (const card of $('nodes-layer').querySelectorAll('.node-card')) {
      const id = card.dataset.id;
      if (id) state.nodeDims.set(id, { w: card.offsetWidth || 256, h: card.offsetHeight || 96 });
    }
  }

  function focusNode(id) {
    const node = state.doc?.nodes?.find((n) => n.id === id);
    if (!node) return;
    state.selectedId = id;
    renderGraph();
    renderInspector(node);
    const stage = $('stage');
    const d = state.nodeDims.get(id) || { w: 256, h: 96 };
    const cx = (node.position?.x ?? 0) + d.w / 2;
    const cy = (node.position?.y ?? 0) + d.h / 2;
    state.scale = Math.max(0.75, Math.min(1.05, state.scale));
    state.tx = stage.clientWidth / 2 - cx * state.scale;
    state.ty = stage.clientHeight / 2 - cy * state.scale;
    applyTransform();
  }

  function fitView() {
    if (!state.doc?.nodes?.length) return;
    measureNodes();
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const n of state.doc.nodes) {
      if (state.filterType !== 'all' && nodeKind(n) !== state.filterType) continue;
      const x = n.position?.x ?? 0, y = n.position?.y ?? 0;
      const d = state.nodeDims.get(n.id) || { w: 258, h: 98 };
      minX = Math.min(minX, x); minY = Math.min(minY, y);
      maxX = Math.max(maxX, x + d.w); maxY = Math.max(maxY, y + d.h);
    }
    if (!Number.isFinite(minX)) return;
    const stage = $('stage');
    const w = stage.clientWidth || 760, h = stage.clientHeight || 520;
    const pad = 74;
    const gw = Math.max(1, maxX - minX + pad * 2);
    const gh = Math.max(1, maxY - minY + pad * 2);
    state.scale = Math.min(1.05, Math.max(0.18, Math.min(w / gw, h / gh)));
    state.tx = (w - (maxX - minX) * state.scale) / 2 - minX * state.scale;
    state.ty = (h - (maxY - minY) * state.scale) / 2 - minY * state.scale;
    applyTransform();
  }

  function autoLayout() {
    if (!state.doc?.nodes?.length) return;
    const nodes = state.doc.nodes;
    const edges = state.doc.edges || [];
    const inputs = nodes.filter((n) => nodeKind(n) === 'wfInput');
    const steps = nodes.filter((n) => nodeKind(n) === 'wfNode');
    const resources = nodes.filter((n) => nodeKind(n) === 'wfResource');

    // Arrange inputs neatly on left column
    inputs.forEach((n, i) => { n.position = { x: 40, y: 60 + i * 138 }; });

    // Layered BFS for steps (ignoring back-edges)
    const stepIds = new Set(steps.map((s) => s.id));
    const adj = new Map(steps.map((s) => [s.id, []]));
    const indeg = new Map(steps.map((s) => [s.id, 0]));
    for (const e of edges) {
      if (!stepIds.has(e.source) || !stepIds.has(e.target)) continue;
      if (edgeWhen(e).toLowerCase().includes('fail')) continue;
      adj.get(e.source).push(e.target);
      indeg.set(e.target, (indeg.get(e.target) || 0) + 1);
    }
    const level = new Map();
    const queue = [];
    for (const s of steps) {
      if ((indeg.get(s.id) || 0) === 0) { level.set(s.id, 0); queue.push(s.id); }
    }
    if (!queue.length && steps.length) { level.set(steps[0].id, 0); queue.push(steps[0].id); }
    while (queue.length) {
      const cur = queue.shift();
      const lv = level.get(cur) || 0;
      for (const nxt of adj.get(cur) || []) {
        if (!level.has(nxt)) { level.set(nxt, lv + 1); queue.push(nxt); }
      }
    }
    steps.forEach((s) => { if (!level.has(s.id)) level.set(s.id, 0); });

    const cols = new Map();
    for (const s of steps) {
      const lv = level.get(s.id) || 0;
      if (!cols.has(lv)) cols.set(lv, []);
      cols.get(lv).push(s);
    }
    const startX = inputs.length ? 360 : 60;
    let maxStepY = 300;
    for (const [lv, group] of [...cols.entries()].sort((a, b) => a[0] - b[0])) {
      group.forEach((s, idx) => {
        const y = 80 + idx * 170;
        s.position = { x: startX + lv * 330, y };
        maxStepY = Math.max(maxStepY, y + 140);
      });
    }

    // Arrange resources in a neat grid below the main pipeline
    const resStartY = Math.max(maxStepY + 110, inputs.length * 138 + 110);
    resources.forEach((r, idx) => {
      const col = idx % 5;
      const row = Math.floor(idx / 5);
      r.position = { x: startX + col * 276, y: resStartY + row * 145 };
    });

    renderGraph();
    requestAnimationFrame(fitView);
    scheduleSavePositions();
    toast('已按拓扑层级整理画布布局');
  }

  function renderNodes() {
    const layer = $('nodes-layer');
    layer.innerHTML = '';
    if (!state.doc?.nodes) return;

    const nodes = state.doc.nodes;
    const edges = state.doc.edges || [];
    const runNodes = state.runState?.nodes || {};
    const focusId = state.selectedId || state.hoveredId;
    const connected = new Set();
    if (focusId) {
      connected.add(focusId);
      for (const e of edges) {
        if (e.source === focusId) connected.add(e.target);
        if (e.target === focusId) connected.add(e.source);
      }
    }
    const q = state.search.trim().toLowerCase();

    let cStep = 0, cInp = 0, cRes = 0;
    for (const n of nodes) {
      const k = nodeKind(n);
      if (k === 'wfNode') cStep++;
      else if (k === 'wfInput') cInp++;
      else cRes++;

      if (state.filterType !== 'all' && k !== state.filterType) continue;

      const card = document.createElement('div');
      const isSel = state.selectedId === n.id;
      const isDim = focusId && !connected.has(n.id);
      const hit = q && (
        n.id.toLowerCase().includes(q) ||
        nodeTitle(n).toLowerCase().includes(q) ||
        String(n.data?.prompt || n.data?.description || '').toLowerCase().includes(q)
      );
      card.className = 'node-card type-' + k + (isSel ? ' selected' : '') + (isDim ? ' dimmed' : '') + (hit ? ' search-hit' : '');
      card.dataset.id = n.id;
      card.style.left = (n.position?.x ?? 0) + 'px';
      card.style.top = (n.position?.y ?? 0) + 'px';
      card.style.setProperty('--node-color', nodeColor(n));

      const rn = runNodes[n.id];
      const kindLabel = k === 'wfInput' ? 'INPUT' : k === 'wfResource' ? 'ASSET' : 'STEP';
      let desc = '';
      const chips = [];

      if (k === 'wfNode') {
        desc = String(n.data?.prompt || '').replace(/\\s+/g, ' ').trim();
        chips.push(\`<span class="chip">\${esc(n.id)}</span>\`);
        if (rn?.status) chips.push(\`<span class="chip st-\${esc(rn.status)}">\${esc(rn.status)}</span>\`);
      } else if (k === 'wfInput') {
        desc = n.data?.hint || n.data?.placeholder || '';
        if (n.data?.required) chips.push('<span class="chip req">必填</span>');
        if (n.data?.default) chips.push(\`<span class="chip">默认: \${esc(n.data.default)}</span>\`);
        if (Array.isArray(n.data?.options)) chips.push(\`<span class="chip">\${n.data.options.length} 选项</span>\`);
      } else {
        desc = n.data?.description || '';
        const items = Array.isArray(n.data?.items) ? n.data.items : [];
        for (const it of items.slice(0, 2)) {
          const cls = it.kind === 'skill' ? 'chip skill' : 'chip';
          chips.push(\`<span class="\${cls}">\${esc(it.kind)}: \${esc(it.value || it.path || '')}</span>\`);
        }
        if (items.length > 2) chips.push(\`<span class="chip">+\${items.length - 2}</span>\`);
      }

      card.innerHTML = \`
        <div class="port in"></div>
        <div class="port out"></div>
        <div class="node-accent"></div>
        <div class="node-body">
          <div class="node-top">
            <div class="node-title-row">
              <div class="node-icon">\${nodeIcon(n)}</div>
              <div class="node-title">\${esc(nodeTitle(n))}</div>
            </div>
            <span class="node-kind-badge">\${kindLabel}</span>
          </div>
          \${desc ? \`<div class="node-desc">\${esc(desc)}</div>\` : ''}
          \${chips.length ? \`<div class="node-chips">\${chips.join('')}</div>\` : ''}
        </div>
      \`;

      // Smooth 60fps Node Dragging + Click Detection
      card.addEventListener('mousedown', (ev) => {
        if (ev.button !== 0) return;
        ev.stopPropagation();
        const startX = ev.clientX, startY = ev.clientY;
        const origX = n.position?.x ?? 0, origY = n.position?.y ?? 0;
        let moved = false;
        const onMove = (mv) => {
          const dx = (mv.clientX - startX) / state.scale;
          const dy = (mv.clientY - startY) / state.scale;
          if (!moved && Math.hypot(mv.clientX - startX, mv.clientY - startY) > 4) {
            moved = true;
            card.classList.add('dragging-node');
          }
          if (moved) {
            n.position = { x: Math.round(origX + dx), y: Math.round(origY + dy) };
            card.style.left = n.position.x + 'px';
            card.style.top = n.position.y + 'px';
            scheduleOverlayRender({ skipMeasure: true, minimap: true });
          }
        };
        const onUp = () => {
          window.removeEventListener('mousemove', onMove);
          window.removeEventListener('mouseup', onUp);
          card.classList.remove('dragging-node');
          if (!moved) {
            state.selectedId = state.selectedId === n.id ? null : n.id;
            renderGraph();
            renderInspector(state.selectedId ? n : null);
          } else {
            scheduleSavePositions();
          }
        };
        window.addEventListener('mousemove', onMove);
        window.addEventListener('mouseup', onUp);
      });

      card.addEventListener('mouseenter', () => {
        if (state.hoveredId !== n.id) { state.hoveredId = n.id; scheduleOverlayRender({ skipMeasure: true }); }
      });
      card.addEventListener('mouseleave', () => {
        if (state.hoveredId === n.id) { state.hoveredId = null; scheduleOverlayRender({ skipMeasure: true }); }
      });
      layer.appendChild(card);
    }

    $('cnt-step').textContent = String(cStep);
    $('cnt-inp').textContent = String(cInp);
    $('cnt-res').textContent = String(cRes);
    $('cnt-cond').textContent = String(edges.filter((e) => edgeWhen(e)).length);
    $('hud-stats').textContent = \`\${nodes.length} 节点 · \${edges.length} 连线\`;
  }

  function renderEdges(skipMeasure = false) {
    const svg = $('edges-svg');
    svg.innerHTML = \`
      <defs>
        <filter id="glow-soft" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="2.5" result="blur"/>
          <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
        </filter>
        <marker id="arr-main" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
          <path d="M 0 1.2 L 9.5 5 L 0 8.8 z" fill="#64748b"></path>
        </marker>
        <marker id="arr-hi" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M 0 1.2 L 9.5 5 L 0 8.8 z" fill="#38bdf8"></path>
        </marker>
        <marker id="arr-pass" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M 0 1.2 L 9.5 5 L 0 8.8 z" fill="#22c55e"></path>
        </marker>
        <marker id="arr-fail" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M 0 1.2 L 9.5 5 L 0 8.8 z" fill="#fb7185"></path>
        </marker>
      </defs>
    \`;
    if (!state.doc?.nodes?.length) return;
    if (!skipMeasure || state.nodeDims.size === 0) measureNodes();

    const byId = new Map(state.doc.nodes.map((n) => [n.id, n]));
    const edges = state.doc.edges || [];
    const focusId = state.selectedId || state.hoveredId;

    for (const e of edges) {
      const s = byId.get(e.source), t = byId.get(e.target);
      if (!s || !t) continue;
      if (state.filterType !== 'all' && (nodeKind(s) !== state.filterType || nodeKind(t) !== state.filterType)) continue;

      const stepEdge = isStepEdge(e, byId);
      const isFocused = focusId && (e.source === focusId || e.target === focusId);
      if (!stepEdge && !state.showAuxWires && !isFocused) continue;

      const sd = state.nodeDims.get(s.id) || { w: 256, h: 96 };
      const td = state.nodeDims.get(t.id) || { w: 256, h: 96 };
      const sx = s.position?.x ?? 0, sy = s.position?.y ?? 0;
      const tx = t.position?.x ?? 0, ty = t.position?.y ?? 0;

      const when = edgeWhen(e);
      const isPass = when.toLowerCase() === 'pass';
      const isFail = when.toLowerCase().includes('fail');
      const isBackEdge = tx + td.w * 0.38 < sx;

      let d, lx, ly;
      if (isBackEdge) {
        const x1 = sx + sd.w / 2, y1 = sy + sd.h;
        const x2 = tx + td.w / 2, y2 = ty + td.h;
        const drop = Math.max(y1, y2) + 82 + Math.min(100, Math.abs(x1 - x2) * 0.14);
        d = \`M \${x1} \${y1} C \${x1} \${drop}, \${x2} \${drop}, \${x2} \${y2}\`;
        lx = (x1 + x2) / 2;
        ly = drop - 18;
      } else {
        const x1 = sx + sd.w, y1 = sy + sd.h / 2;
        const x2 = tx, y2 = ty + td.h / 2;
        const dx = Math.max(52, Math.abs(x2 - x1) * 0.44);
        d = \`M \${x1} \${y1} C \${x1 + dx} \${y1}, \${x2 - dx} \${y2}, \${x2} \${y2}\`;
        lx = (x1 + x2) / 2;
        ly = (y1 + y2) / 2;
      }

      let stroke = stepEdge ? '#5b708f' : 'rgba(148,163,184,0.34)';
      let marker = 'url(#arr-main)';
      if (isPass) { stroke = '#22c55e'; marker = 'url(#arr-pass)'; }
      else if (isFail) { stroke = '#fb7185'; marker = 'url(#arr-fail)'; }
      else if (isFocused) { stroke = '#38bdf8'; marker = 'url(#arr-hi)'; }

      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', d);
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', stroke);
      path.setAttribute('stroke-width', isFocused ? '2.8' : stepEdge ? '2.1' : '1.3');
      path.setAttribute('stroke-linecap', 'round');
      if (isBackEdge || isFocused || isFail) {
        path.setAttribute('stroke-dasharray', isBackEdge ? '8 5' : isFocused ? '7 5' : '5 4');
        if (isFocused || isBackEdge) path.setAttribute('class', 'edge-animated');
      } else if (!stepEdge) {
        path.setAttribute('stroke-dasharray', '4 4');
      }
      if (isFocused || isPass || isFail) path.setAttribute('filter', 'url(#glow-soft)');
      path.setAttribute('opacity', focusId && !isFocused ? '0.18' : isFocused ? '1' : stepEdge ? '0.9' : '0.68');
      path.setAttribute('marker-end', marker);
      svg.appendChild(path);

      if (when) {
        const txt = String(when).slice(0, 22);
        const pw = txt.length * 7.4 + 18;
        const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        g.setAttribute('opacity', focusId && !isFocused ? '0.24' : '1');

        const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        rect.setAttribute('x', String(lx - pw / 2));
        rect.setAttribute('y', String(ly - 11));
        rect.setAttribute('width', String(pw));
        rect.setAttribute('height', '21');
        rect.setAttribute('rx', '10.5');
        rect.setAttribute('fill', isPass ? '#0a2618' : isFail ? '#2d0f18' : '#131c2e');
        rect.setAttribute('stroke', stroke);
        rect.setAttribute('stroke-width', '1.3');
        g.appendChild(rect);

        const label = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        label.setAttribute('x', String(lx));
        label.setAttribute('y', String(ly + 3.2));
        label.setAttribute('fill', isPass ? '#4ade80' : isFail ? '#fda4af' : '#fcd34d');
        label.setAttribute('font-size', '10.5');
        label.setAttribute('font-weight', '700');
        label.setAttribute('text-anchor', 'middle');
        label.textContent = txt;
        g.appendChild(label);
        svg.appendChild(g);
      }
    }
  }

  function renderMinimap() {
    const svg = $('minimap-svg');
    if (!state.doc?.nodes?.length) { svg.innerHTML = ''; return; }
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const n of state.doc.nodes) {
      const x = n.position?.x ?? 0, y = n.position?.y ?? 0;
      minX = Math.min(minX, x); minY = Math.min(minY, y);
      maxX = Math.max(maxX, x + 260); maxY = Math.max(maxY, y + 100);
    }
    const pad = 70;
    const vw = Math.max(120, maxX - minX + pad * 2);
    const vh = Math.max(120, maxY - minY + pad * 2);
    svg.setAttribute('viewBox', \`\${minX - pad} \${minY - pad} \${vw} \${vh}\`);

    const rects = state.doc.nodes.map((n) => {
      const x = n.position?.x ?? 0, y = n.position?.y ?? 0;
      const c = nodeColor(n);
      const op = state.selectedId === n.id ? '1' : '0.78';
      return \`<rect x="\${x}" y="\${y}" width="248" height="88" rx="18" fill="\${c}" opacity="\${op}"/>\`;
    }).join('');

    // Live viewport rectangle indicator
    const stage = $('stage');
    const vx = -state.tx / state.scale;
    const vy = -state.ty / state.scale;
    const vWidth = (stage.clientWidth || 700) / state.scale;
    const vHeight = (stage.clientHeight || 500) / state.scale;
    const vpRect = \`<rect x="\${vx}" y="\${vy}" width="\${vWidth}" height="\${vHeight}" rx="20" fill="rgba(56,189,248,0.10)" stroke="#38bdf8" stroke-width="\${Math.max(10, vw * 0.008)}"/>\`;
    svg.innerHTML = rects + vpRect;
  }

  function renderGraph() {
    renderNodes();
    renderEdges();
    renderMinimap();
  }

  function renderInspector(node) {
    const box = $('inspector');
    if (!node) {
      const wf = state.currentWorkflow || '未选择';
      const nc = state.doc?.nodes?.length ?? 0;
      const ec = state.doc?.edges?.length ?? 0;
      box.innerHTML = \`
        <div class="sec-head"><span>工作流概览</span></div>
        <div class="insp-card">
          <div class="insp-title">⚡ \${esc(wf)}</div>
          <div class="insp-sub">\${nc} 节点 · \${ec} 连线</div>
          <div style="font-size:12px;color:var(--text-2);line-height:1.6">
            点击任意卡片可进入聚光灯聚焦模式，查看完整提示词与条件回边；直接拖拽卡片可微调位置，点击「✦ 整理布局」可一键拓扑重排。
          </div>
          <div class="kbd-row">
            <span><kbd>F</kbd> 适应画布</span>
            <span><kbd>L</kbd> 整理布局</span>
            <span><kbd>/</kbd> 搜索</span>
            <span><kbd>T</kbd> 主题</span>
            <span><kbd>Esc</kbd> 取消聚焦</span>
          </div>
        </div>
      \`;
      return;
    }

    const k = nodeKind(node);
    const edges = state.doc?.edges || [];
    const byId = new Map((state.doc?.nodes || []).map((n) => [n.id, n]));
    const incoming = edges.filter((e) => e.target === node.id);
    const outgoing = edges.filter((e) => e.source === node.id);
    const rn = state.runState?.nodes?.[node.id];

    let bodyTitle = '提示词正文';
    let bodyText = node.data?.prompt || '';
    let isMarkdown = true;
    if (k === 'wfInput') {
      bodyTitle = '输入项配置';
      isMarkdown = false;
      bodyText = JSON.stringify({
        question: node.data?.question,
        required: !!node.data?.required,
        default: node.data?.default,
        options: node.data?.options,
        placeholder: node.data?.placeholder,
        hint: node.data?.hint,
      }, null, 2);
    } else if (k === 'wfResource') {
      bodyTitle = '资源内容';
      isMarkdown = false;
      bodyText = (node.data?.description ? node.data.description + '\\n\\n' : '') + JSON.stringify(node.data?.items || [], null, 2);
    }

    const renderEdgeList = (list, dir) => {
      if (!list.length) return '<div style="font-size:11.5px;color:var(--muted)">无</div>';
      return list.map((e) => {
        const otherId = dir === 'in' ? e.source : e.target;
        const other = byId.get(otherId);
        const w = edgeWhen(e);
        const wCls = w.toLowerCase() === 'pass' ? 'when-tag pass' : w.toLowerCase().includes('fail') ? 'when-tag fail' : 'when-tag';
        const note = e.data?.handoff?.note || '';
        return \`
          <div class="rel-edge" data-jump="\${esc(otherId)}">
            <div><strong>\${dir === 'in' ? '←' : '→'} \${esc(other ? nodeTitle(other) : otherId)}</strong></div>
            \${w ? \`<span class="\${wCls}">when: \${esc(w)}</span>\` : ''}
            \${note ? \`<div style="color:var(--text-2);font-size:11px">\${esc(note)}</div>\` : ''}
          </div>
        \`;
      }).join('');
    };

    const contentBlock = isMarkdown && !state.rawPromptMode
      ? \`<div class="md-box">\${renderSimpleMarkdown(bodyText)}</div>\`
      : \`<pre class="pre-box">\${esc(bodyText || '(空)')}</pre>\`;

    box.innerHTML = \`
      <div class="sec-head"><span>节点详情</span><span style="color:\${nodeColor(node)}">\${k === 'wfInput' ? 'INPUT' : k === 'wfResource' ? 'ASSET' : 'STEP'}</span></div>
      <div class="insp-card">
        <div class="insp-title">\${nodeIcon(node)} \${esc(nodeTitle(node))}</div>
        <div class="insp-sub">id: \${esc(node.id)}</div>
        \${rn ? \`<div>状态：<span class="chip st-\${esc(rn.status)}">\${esc(rn.status)}</span>\${rn.summary ? '<div style="margin-top:6px;color:var(--text-2);font-size:12px">' + esc(rn.summary) + '</div>' : ''}</div>\` : ''}
      </div>
      <div>
        <div class="sec-head">
          <span>\${bodyTitle}</span>
          <span style="display:flex;gap:5px">
            \${isMarkdown ? \`<button class="btn" id="btn-raw-toggle" style="padding:2px 7px;font-size:10.5px">\${state.rawPromptMode ? '渲染视图' : '源码'}</button>\` : ''}
            <button class="btn" id="btn-copy-body" style="padding:2px 7px;font-size:10.5px">复制</button>
          </span>
        </div>
        \${contentBlock}
      </div>
      <div>
        <div class="sec-head"><span>下游出边 (\${outgoing.length})</span></div>
        <div class="list">\${renderEdgeList(outgoing, 'out')}</div>
      </div>
      <div>
        <div class="sec-head"><span>上游入边 (\${incoming.length})</span></div>
        <div class="list">\${renderEdgeList(incoming, 'in')}</div>
      </div>
    \`;

    const rawBtn = $('btn-raw-toggle');
    if (rawBtn) rawBtn.onclick = () => { state.rawPromptMode = !state.rawPromptMode; renderInspector(node); };
    const copyBtn = $('btn-copy-body');
    if (copyBtn) copyBtn.onclick = () => {
      navigator.clipboard?.writeText(bodyText).then(() => toast('已复制节点内容')).catch(() => {});
    };
    for (const el of box.querySelectorAll('[data-jump]')) {
      el.addEventListener('click', () => focusNode(el.getAttribute('data-jump')));
    }
  }

  function renderSidebar() {
    $('wf-count').textContent = String(state.workflows.length);
    $('run-count').textContent = String(state.runs.length);

    const sel = $('wf-select');
    sel.innerHTML = '';
    for (const wf of state.workflows) {
      const opt = document.createElement('option');
      opt.value = wf.name;
      opt.textContent = wf.name;
      if (wf.name === state.currentWorkflow) opt.selected = true;
      sel.appendChild(opt);
    }

    const wfList = $('wf-list');
    if (!state.workflows.length) {
      wfList.innerHTML = '<div class="empty-state">暂无工作流<br>可导入 .wf.zip 或让 AI 创建</div>';
    } else {
      wfList.innerHTML = '';
      for (const wf of state.workflows) {
        const div = document.createElement('div');
        div.className = 'list-item' + (wf.name === state.currentWorkflow ? ' active' : '');
        div.innerHTML = \`<span class="list-name">⚡ \${esc(wf.name)}</span><span class="count-pill">\${wf.nodeCount ?? 0}</span>\`;
        div.onclick = () => selectWorkflow(wf.name);
        wfList.appendChild(div);
      }
    }

    const runList = $('run-list');
    runList.innerHTML = '';
    if (!state.runs.length) {
      runList.innerHTML = '<div style="font-size:11.5px;color:var(--muted);padding:4px 6px">暂无执行实例</div>';
    }
    for (const r of state.runs.slice(0, 12)) {
      const div = document.createElement('div');
      div.className = 'list-item';
      div.innerHTML = \`<span class="list-name">\${esc(r.workflow)}</span><span class="count-pill">\${esc(r.status || 'run')}</span>\`;
      div.onclick = async () => {
        try {
          const detail = await apiGet('/api/wf-run?id=' + encodeURIComponent(r.id));
          if (detail) {
            state.runState = detail.state || null;
            if (r.workflow) await selectWorkflow(r.workflow, true);
            else renderGraph();
          }
        } catch {}
      };
      runList.appendChild(div);
    }
  }

  async function selectWorkflow(name, keepRun = false) {
    state.currentWorkflow = name;
    state.selectedId = null;
    if (!keepRun) state.runState = null;
    renderSidebar();
    try {
      const data = await apiGet('/api/wf-get?name=' + encodeURIComponent(name));
      if (data?.document) {
        state.doc = data.document;
        renderGraph();
        requestAnimationFrame(fitView);
        renderInspector(null);
      }
    } catch (e) {
      toast('加载失败: ' + e.message);
    }
  }

  async function refreshAll() {
    try {
      const data = await apiGet('/api/wf-list');
      if (!data) return;
      state.workflows = data.workflows || [];
      state.runs = data.runs || [];
      if (!state.currentWorkflow && state.workflows.length) {
        state.currentWorkflow = state.workflows[0].name;
      }
      renderSidebar();
      if (state.currentWorkflow) await selectWorkflow(state.currentWorkflow, true);
    } catch (e) {
      if (MODE === 'web') toast('刷新失败: ' + e.message);
    }
  }

  // Pan & Zoom
  let dragging = false, lx = 0, ly = 0;
  const stage = $('stage');
  stage.addEventListener('mousedown', (e) => {
    if (e.target.closest('.node-card, .canvas-hud, .legend, .minimap')) return;
    dragging = true; lx = e.clientX; ly = e.clientY;
    stage.classList.add('dragging');
  });
  stage.addEventListener('click', (e) => {
    if (!e.target.closest('.node-card, .canvas-hud, .legend, .minimap') && state.selectedId) {
      state.selectedId = null;
      renderGraph();
      renderInspector(null);
    }
  });
  window.addEventListener('mouseup', () => { dragging = false; stage.classList.remove('dragging'); });
  window.addEventListener('mousemove', (e) => {
    if (!dragging) return;
    state.tx += e.clientX - lx; state.ty += e.clientY - ly;
    lx = e.clientX; ly = e.clientY;
    applyTransform();
  });
  stage.addEventListener('wheel', (e) => {
    e.preventDefault();
    const rect = stage.getBoundingClientRect();
    const mx = e.clientX - rect.left, my = e.clientY - rect.top;
    const prev = state.scale;
    const next = Math.min(2.2, Math.max(0.16, prev * (e.deltaY < 0 ? 1.1 : 0.9)));
    state.tx = mx - (mx - state.tx) * (next / prev);
    state.ty = my - (my - state.ty) * (next / prev);
    state.scale = next;
    applyTransform();
  }, { passive: false });

  // Filter pills
  for (const pill of $('legend').querySelectorAll('[data-filter]')) {
    pill.addEventListener('click', () => {
      state.filterType = pill.getAttribute('data-filter') || 'all';
      for (const p of $('legend').querySelectorAll('[data-filter]')) {
        p.classList.toggle('active', p === pill);
      }
      renderGraph();
      requestAnimationFrame(fitView);
    });
  }

  // Controls & Keyboard shortcuts
  $('wf-select').onchange = (e) => selectWorkflow(e.target.value);
  $('search-box').oninput = (e) => { state.search = e.target.value; renderNodes(); };
  $('btn-aux-wires').onclick = () => {
    state.showAuxWires = !state.showAuxWires;
    $('btn-aux-wires').classList.toggle('active', state.showAuxWires);
    renderEdges();
  };
  $('btn-layout').onclick = autoLayout;
  $('btn-theme').onclick = () => {
    const cur = document.documentElement.getAttribute('data-theme');
    document.documentElement.setAttribute('data-theme', cur === 'light' ? 'dark' : 'light');
  };
  $('btn-left').onclick = () => { $('app').classList.toggle('no-left'); setTimeout(fitView, 200); };
  $('btn-right').onclick = () => { $('app').classList.toggle('no-right'); setTimeout(fitView, 200); };
  $('btn-zoom-in').onclick = () => { state.scale = Math.min(2.2, state.scale * 1.18); applyTransform(); };
  $('btn-zoom-out').onclick = () => { state.scale = Math.max(0.16, state.scale * 0.85); applyTransform(); };
  $('btn-fit').onclick = fitView;
  $('minimap').onclick = fitView;
  $('btn-refresh').onclick = refreshAll;
  $('btn-plan').onclick = async () => {
    if (!state.currentWorkflow) return toast('请先选择一个工作流');
    try {
      const res = await apiGet('/api/wf-plan?name=' + encodeURIComponent(state.currentWorkflow));
      const text = res?.plan || JSON.stringify(res, null, 2);
      $('app').classList.remove('no-right');
      $('inspector').innerHTML = \`
        <div class="sec-head"><span>编译后的派发计划</span><button class="btn" id="btn-copy-plan">复制</button></div>
        <pre class="pre-box" style="max-height:78vh">\${esc(text)}</pre>
      \`;
      $('btn-copy-plan').onclick = () => {
        navigator.clipboard?.writeText(text).then(() => toast('已复制派发计划到剪贴板')).catch(() => {});
      };
      if (res?.plan && navigator.clipboard) {
        navigator.clipboard.writeText(res.plan).then(() => toast('已编译并复制派发计划')).catch(() => {});
      }
    } catch (e) {
      toast('编译失败: ' + e.message);
    }
  };

  window.addEventListener('keydown', (e) => {
    if (document.activeElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) {
      if (e.key === 'Escape') document.activeElement.blur();
      return;
    }
    if (e.key === 'f' || e.key === 'F') { e.preventDefault(); fitView(); }
    else if (e.key === 'l' || e.key === 'L') { e.preventDefault(); autoLayout(); }
    else if (e.key === 't' || e.key === 'T') { e.preventDefault(); $('btn-theme').click(); }
    else if (e.key === '/') { e.preventDefault(); $('search-box').focus(); }
    else if (e.key === 'Escape' && state.selectedId) {
      state.selectedId = null; renderGraph(); renderInspector(null);
    }
  });

  window.addEventListener('message', (event) => {
    const msg = event.data;
    if (!msg || typeof msg !== 'object') return;
    const payload = msg.params?.structuredContent || msg.result?.structuredContent || msg.structuredContent;
    if (payload && typeof payload === 'object') {
      if (Array.isArray(payload.workflows)) state.workflows = payload.workflows;
      if (Array.isArray(payload.runs)) state.runs = payload.runs;
      if (payload.workflow) state.currentWorkflow = payload.workflow;
      if (payload.document) {
        state.doc = payload.document;
        renderSidebar();
        renderGraph();
        requestAnimationFrame(fitView);
        renderInspector(null);
      } else {
        renderSidebar();
      }
    }
  });

  if (INITIAL_DATA && typeof INITIAL_DATA === 'object') {
    if (Array.isArray(INITIAL_DATA.workflows)) state.workflows = INITIAL_DATA.workflows;
    if (Array.isArray(INITIAL_DATA.runs)) state.runs = INITIAL_DATA.runs;
    if (INITIAL_DATA.workflow) state.currentWorkflow = INITIAL_DATA.workflow;
    if (INITIAL_DATA.document) {
      state.doc = INITIAL_DATA.document;
      renderSidebar();
      renderGraph();
      requestAnimationFrame(fitView);
      renderInspector(null);
    } else {
      renderSidebar();
    }
  }

  function updateBadgeButton() {
    const btn = $('btn-updates');
    if (!btn) return;
    const u = state.updates;
    if (!u) return;
    const updatable = u.updatablePackCount || 0;
    const pluginNew = Boolean(u.plugin && u.plugin.updateAvailable && u.plugin.latestVersion);
    if (pluginNew) {
      btn.textContent = '↑ v' + u.plugin.latestVersion;
      btn.classList.add('has-update');
    } else if (updatable > 0) {
      btn.textContent = '↑ ' + updatable + ' 包可更新';
      btn.classList.add('has-update');
    } else {
      btn.textContent = 'v' + (u.currentVersion || '1.4.0');
      btn.classList.remove('has-update');
    }
  }

  function renderUpdateModal() {
    const body = $('upd-body');
    if (!body) return;
    const u = state.updates;
    if (!u) {
      body.innerHTML = '<div class="empty-state">暂未获取更新信息，点击「立即检查」刷新。</div>';
      return;
    }
    const p = u.plugin || null;
    const pluginStatus = p && p.updateAvailable && p.latestVersion
      ? \`<span class="upd-pill warn">发现新版本 v\${esc(p.latestVersion)}</span>\`
      : '<span class="upd-pill ok">已是最新</span>';
    const pluginLinks = [];
    if (p && p.updateAvailable && p.releaseUrl) {
      pluginLinks.push(\`<a class="btn primary" href="\${esc(p.releaseUrl)}" target="_blank" rel="noreferrer">发布说明</a>\`);
    }
    if (p && p.updateAvailable && p.localZipUrl) {
      pluginLinks.push(\`<a class="btn" href="\${esc(p.localZipUrl)}" target="_blank" rel="noreferrer">下载本地包</a>\`);
    }
    const pluginHtml = \`
      <div class="upd-card">
        <div class="upd-meta">
          <div class="upd-title">插件引擎 v\${esc(u.currentVersion || '1.4.0')} \${pluginStatus}</div>
          <div class="upd-desc">\${u.error ? esc(u.error) : 'SHA-256 校验同步 · 离线静默降级'}</div>
        </div>
        <div class="upd-actions">\${pluginLinks.join('')}</div>
      </div>
    \`;

    const packs = Array.isArray(u.packs) ? u.packs : [];
    const packsHtml = packs.length
      ? packs.map((pack) => {
          const busy = state.installingPack === pack.name;
          const badge = pack.status === 'up_to_date'
            ? \`<span class="upd-pill ok">已最新 v\${esc(pack.version)}</span>\`
            : pack.status === 'update_available'
              ? \`<span class="upd-pill warn">v\${esc(pack.localVersion ?? 0)} → v\${esc(pack.version)}</span>\`
              : \`<span class="upd-pill">未安装 · v\${esc(pack.version)}</span>\`;
          const btnHtml = pack.status === 'up_to_date'
            ? \`<button class="btn" data-open-wf="\${esc(pack.name)}">打开</button>\`
            : \`<button class="btn \${pack.status === 'update_available' ? 'primary' : ''}" data-install-pack="\${esc(pack.name)}" \${state.installingPack ? 'disabled' : ''}>\${busy ? '校验安装中…' : (pack.status === 'update_available' ? '更新' : '安装')}</button>\`;
          return \`
            <div class="upd-card">
              <div class="upd-meta">
                <div class="upd-title">⚡ \${esc(pack.name)} \${badge}</div>
                <div class="upd-desc">\${esc(pack.note || '')}\${pack.note ? ' · ' : ''}\${pack.nodeCount ?? 0} 节点 · \${pack.edgeCount ?? 0} 连线</div>
              </div>
              <div class="upd-actions">\${btnHtml}</div>
            </div>
          \`;
        }).join('')
      : '<div class="empty-state">尚无工作流清单，可在启动前设置 JAILBREAK_WORKFLOW_UPDATE_CATALOG_URL。</div>';

    body.innerHTML = pluginHtml + '<div class="sec-head"><span>工作流库（SHA-256 校验）</span><span>' + packs.length + '</span></div>' + packsHtml;

    for (const el of body.querySelectorAll('[data-open-wf]')) {
      el.onclick = () => {
        const name = el.getAttribute('data-open-wf');
        $('upd-backdrop').classList.remove('open');
        if (name) selectWorkflow(name);
      };
    }
    for (const el of body.querySelectorAll('[data-install-pack]')) {
      el.onclick = async () => {
        const name = el.getAttribute('data-install-pack');
        if (!name) return;
        state.installingPack = name;
        renderUpdateModal();
        try {
          const res = await apiPost('/api/updates/install', { name });
          toast(res?.mode === 'merge' ? \`已无损更新「\${name}」至 v\${res.version}\` : \`已校验安装「\${name}」v\${res?.version ?? ''}\`);
          await refreshAll();
          await fetchUpdates(false);
        } catch (err) {
          toast('安装失败: ' + err.message);
        } finally {
          state.installingPack = null;
          renderUpdateModal();
        }
      };
    }
  }

  async function fetchUpdates(force = false) {
    try {
      const data = await apiGet('/api/updates' + (force ? '?force=1' : ''));
      if (data) {
        state.updates = data;
        updateBadgeButton();
        renderUpdateModal();
      }
    } catch (err) {
      if (force) toast('检查更新失败: ' + err.message);
    }
  }

  $('btn-updates').onclick = () => {
    $('upd-backdrop').classList.add('open');
    renderUpdateModal();
    if (!state.updates) void fetchUpdates(true);
  };
  $('btn-upd-close').onclick = () => $('upd-backdrop').classList.remove('open');
  $('upd-backdrop').onclick = (e) => { if (e.target === $('upd-backdrop')) $('upd-backdrop').classList.remove('open'); };
  $('btn-upd-force').onclick = () => void fetchUpdates(true);

  if (MODE === 'web' || STUDIO_URL) {
    refreshAll();
    void fetchUpdates(false);
    try {
      const es = new EventSource((apiBase() || '') + '/api/events');
      es.onmessage = () => refreshAll();
    } catch {}
  }
})();
</script>
</body>
</html>`
}
