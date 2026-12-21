/**
 * Universal multi-host exports for `@minglink/dsh-jailbreak-workflow/universal`.
 *
 * Zero `@deepseek-ai/*` runtime dependencies — works in DeepSeek Harness,
 * Google Antigravity, Claude Code, OpenAI Codex, Grok, Cursor, and Node.js.
 *
 * @module @minglink/dsh-jailbreak-workflow/universal
 */

export { startCanvasServer } from './canvasServer.ts'
export {
  createUniversalMcpHandler,
  MCP_APP_MIME_TYPE,
  MCP_APP_RESOURCE_URI,
  type McpServerOptions,
  runStdioMcpServer,
  type UniversalMcpHandler,
} from './mcpServer.ts'
export {
  bundledPresetsDir,
  createUniversalRuntime,
  defaultDataDir,
  defaultSkillsRoot,
  type ExportSkillOptions,
  type ImportPackOptions,
  type SeedPresetsResult,
  type StudioChangeEvent,
  type SyncedSkillEntry,
  type UniversalRuntime,
  type UniversalRuntimeOptions,
} from './runtime.ts'
export { renderStudioHtml, type StudioHtmlOptions } from './studioHtml.ts'
export {
  type RunningStudioServer,
  type StudioServerOptions,
  startStudioServer,
} from './studioServer.ts'
