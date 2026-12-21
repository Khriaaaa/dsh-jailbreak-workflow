/**
 * Universal Model Context Protocol (MCP) Server over stdio (JSON-RPC 2.0).
 *
 * Compatible with:
 * - Google Antigravity (including native MCP App `ui://dsh-workflow/studio.html` in Side Pane & Global Sidebar)
 * - Claude Code (`claude mcp add`)
 * - OpenAI Codex (`codex mcp add`)
 * - Grok CLI / Cursor / Windsurf / Cline / OpenCode / any MCP host
 *
 * Zero external MCP SDK runtime dependencies — pure Node.js JSON-RPC 2.0 framing.
 *
 * @module @minglink/dsh-jailbreak-workflow/universal/mcpServer
 */

import { createInterface } from 'node:readline'
import {
  renderError,
  renderSuccess,
  type ToolErrorValue,
  DESCRIPTION as WORKFLOW_TOOL_DESCRIPTION,
  PARAMETERS as WORKFLOW_TOOL_PARAMETERS,
  type WorkflowToolArgs,
} from '../host/tool/handler.ts'
import { pluginVersion } from '../host/version.ts'
import { TOOL_NAME } from '../shared/types.ts'
import { startCanvasServer } from './canvasServer.ts'
import type { UniversalRuntime } from './runtime.ts'
import { renderStudioHtml } from './studioHtml.ts'
import { type RunningStudioServer, startStudioServer } from './studioServer.ts'
import { desktopTrace } from './trace.ts'

export const MCP_APP_RESOURCE_URI = 'ui://dsh-workflow/studio.html'
export const MCP_APP_MIME_TYPE = 'text/html;profile=mcp-app'

interface JsonRpcRequest {
  jsonrpc?: string
  id?: string | number | null
  method: string
  params?: Record<string, unknown>
}

interface JsonRpcResponse {
  jsonrpc: '2.0'
  id: string | number | null
  result?: unknown
  error?: { code: number; message: string; data?: unknown }
}

/** Convert DSH's parameter descriptor map into standard JSON Schema 2020-12. */
function toJsonSchema(node: unknown): Record<string, unknown> {
  if (typeof node !== 'object' || node === null) return { type: 'string' }
  const src = node as Record<string, unknown>
  const out: Record<string, unknown> = {}
  if (typeof src.type === 'string') out.type = src.type
  if (typeof src.description === 'string') out.description = src.description
  if (Array.isArray(src.enum)) out.enum = src.enum
  if (src.additionalProperties !== undefined) out.additionalProperties = src.additionalProperties
  if (src.items !== undefined) out.items = toJsonSchema(src.items)
  if (typeof src.properties === 'object' && src.properties !== null) {
    const props: Record<string, unknown> = {}
    const required: string[] = []
    for (const [k, v] of Object.entries(src.properties as Record<string, unknown>)) {
      props[k] = toJsonSchema(v)
      if (typeof v === 'object' && v !== null && (v as Record<string, unknown>).required === true) {
        required.push(k)
      }
    }
    out.properties = props
    if (required.length > 0) out.required = required
  }
  return out
}

function workflowToolInputSchema(): Record<string, unknown> {
  const properties: Record<string, unknown> = {}
  const required: string[] = []
  for (const [key, spec] of Object.entries(WORKFLOW_TOOL_PARAMETERS)) {
    properties[key] = toJsonSchema(spec)
    if ('required' in spec && spec.required === true) {
      required.push(key)
    }
  }
  return {
    type: 'object',
    properties,
    required,
    additionalProperties: false,
  }
}

export interface McpServerOptions {
  /** Optional fixed port for the embedded local Studio HTTP server (0 = random free port). */
  studioPort?: number
  /** Disable auto-starting the local HTTP Studio server when `workflow_studio` is called. */
  disableLocalHttp?: boolean
}

export interface UniversalMcpHandler {
  handleRequest(req: JsonRpcRequest): Promise<JsonRpcResponse | null>
  dispose(): Promise<void>
}

export function createUniversalMcpHandler(
  runtime: UniversalRuntime,
  options: McpServerOptions = {},
): UniversalMcpHandler {
  let studio: RunningStudioServer | null = null
  let canvas: ReturnType<typeof startCanvasServer> | undefined

  async function ensureStudio(): Promise<RunningStudioServer | null> {
    if (options.disableLocalHttp) return null
    if (studio === null) {
      studio = await startStudioServer(runtime, {
        ...(options.studioPort !== undefined ? { port: options.studioPort } : {}),
      })
    }
    return studio
  }

  const tools = [
    {
      name: TOOL_NAME,
      description: WORKFLOW_TOOL_DESCRIPTION,
      inputSchema: workflowToolInputSchema(),
    },
    {
      name: 'workflow_canvas',
      title: 'Workflow canvas',
      description:
        'Open the local product canvas with per-step models, accounts, run progress and call history. Show the returned URL to the user. Configure credentials only in the canvas.',
      inputSchema: {
        type: 'object',
        properties: { workflow: { type: 'string' } },
        additionalProperties: false,
      },
    },
    {
      name: 'workflow_trace',
      title: 'Workflow progress and results',
      description:
        'Inspect a direct model run by instance ID. Returns progress, usage, current step and result. Pass a zero-based call index for history. Does not start or repeat a run.',
      inputSchema: {
        type: 'object',
        properties: { instance: { type: 'string' }, index: { type: 'integer', minimum: 0 } },
        required: ['instance'],
        additionalProperties: false,
      },
    },
    {
      name: 'workflow_studio',
      title: 'Workflow Studio',
      description:
        'Legacy Studio preview. For real step model setup, execution and progress, use workflow_canvas. This preview renders natively in Antigravity Side Pane / Sidebar, and starts a live local Web Studio URL for Claude Code, OpenAI Codex, Grok, and browsers. Pass an optional workflow name to focus on.',
      inputSchema: {
        type: 'object',
        properties: {
          workflow: {
            type: 'string',
            description: 'Optional workflow name to focus and display in the canvas.',
          },
        },
        additionalProperties: false,
      },
      _meta: {
        ui: { resourceUri: MCP_APP_RESOURCE_URI },
        'com.google.antigravity/ui': {
          entrypoints: [
            { type: 'aux_pane', title: 'Workflow Studio' },
            { type: 'global', title: 'Workflow Studio' },
          ],
        },
      },
    },
    {
      name: 'workflow_import_pack',
      title: 'Import Workflow Pack (.wf.zip)',
      description:
        'Import a `.wf.zip` (or legacy `.jbwf.zip`) workflow pack into the shared workflow store and install its bundled Skills into `~/.agents/skills`.',
      inputSchema: {
        type: 'object',
        properties: {
          path: {
            type: 'string',
            description: 'Path to the `.wf.zip` workflow pack file on disk.',
          },
          name: {
            type: 'string',
            description: 'Optional target workflow name override.',
          },
          mode: {
            type: 'string',
            enum: ['new', 'merge'],
            description: 'Import mode: new (default) or merge into existing same-named workflow.',
          },
          skillConflict: {
            type: 'string',
            enum: ['skip', 'overwrite'],
            description: 'Conflict policy for bundled skills (default: skip).',
          },
        },
        required: ['path'],
        additionalProperties: false,
      },
    },
    {
      name: 'workflow_export_skill',
      title: 'Export Workflow as Standalone Skill',
      description:
        'Compile a workflow into a portable standalone `SKILL.md` package and install it to `~/.agents/skills/<skillName>` so any agent (Codex, Claude Code, Antigravity, DSH) can run it without plugins.',
      inputSchema: {
        type: 'object',
        properties: {
          workflow: { type: 'string', description: 'Workflow name to export.' },
          skillName: {
            type: 'string',
            description: 'Target skill directory name (kebab-case).',
          },
          description: {
            type: 'string',
            description: 'Short description written to SKILL.md frontmatter.',
          },
          whenToUse: {
            type: 'string',
            description: 'Optional trigger guidance for the skill.',
          },
          version: {
            type: 'number',
            description: 'Optional version number; defaults to latest saved version.',
          },
          overwrite: {
            type: 'boolean',
            description: 'Overwrite existing skill directory (default: true).',
          },
        },
        required: ['workflow', 'skillName', 'description'],
        additionalProperties: false,
      },
    },
    {
      name: 'workflow_sync_skills',
      title: 'Sync Built-in Workflow Skills',
      description:
        'Install the built-in `workflow-authoring`, `workflow-run-state`, and `workflow-board` skills into `~/.agents/skills/` for cross-host agent discovery.',
      inputSchema: {
        type: 'object',
        properties: {},
        additionalProperties: false,
      },
    },
    {
      name: 'workflow_check_updates',
      title: 'Check Plugin & Workflow Catalog Updates',
      description:
        'Check GitHub Releases for a newer plugin version and compare a configured workflow catalog against local versions. Optionally pass `installPack` or `installAll: true` to download, SHA-256 verify, and non-destructively merge/install configured packs.',
      inputSchema: {
        type: 'object',
        properties: {
          force: {
            type: 'boolean',
            description: 'Bypass 6-hour local update cache and query upstream directly.',
          },
          installPack: {
            type: 'string',
            description:
              'Optional configured pack name from catalog.json to download, SHA-256 verify, and install/update.',
          },
          installAll: {
            type: 'boolean',
            description:
              'When true, download and non-destructively update all installed official packs that have newer versions (combine with includeNew to install all packs from Minglink/dsh-workflows).',
          },
          includeNew: {
            type: 'boolean',
            description:
              'When combined with installAll: true, also install not-yet-installed packs from Minglink/dsh-workflows.',
          },
          overwriteSkills: {
            type: 'boolean',
            description:
              'Overwrite conflicting bundled skills during pack install (default: false).',
          },
        },
        additionalProperties: false,
      },
    },
  ]

  const resources = [
    {
      uri: MCP_APP_RESOURCE_URI,
      name: 'Workflow Studio UI',
      description: 'Interactive visual workflow canvas & live run-state viewer (MCP App).',
      mimeType: MCP_APP_MIME_TYPE,
      _meta: {
        ui: {
          prefersBorder: false,
        },
      },
    },
  ]

  async function callTool(name: string, args: Record<string, unknown>): Promise<unknown> {
    await runtime.ensureReady()

    if (name === TOOL_NAME) {
      const value = await runtime.callTool(args as unknown as WorkflowToolArgs)
      const isErr = typeof value === 'object' && value !== null && 'error' in value
      const block = isErr ? renderError(value as ToolErrorValue) : renderSuccess(value)
      return {
        content: [block],
        structuredContent: typeof value === 'object' && value !== null ? value : { value },
        ...(isErr ? { isError: true } : {}),
      }
    }

    if (name === 'workflow_canvas') {
      if (options.disableLocalHttp)
        return { isError: true, content: [{ type: 'text', text: 'Local HTTP is disabled.' }] }
      canvas ??= startCanvasServer(runtime).catch((error) => {
        canvas = undefined
        throw error
      })
      const url = new URL((await canvas).url)
      if (typeof args.workflow === 'string' && args.workflow)
        url.searchParams.set('workflow', args.workflow)
      return { content: [{ type: 'text', text: url.href }], structuredContent: { url: url.href } }
    }
    if (name === 'workflow_trace') {
      const trace =
        typeof args.instance === 'string'
          ? await runtime.runs.models?.trace(
              args.instance,
              typeof args.index === 'number' ? args.index : undefined,
            )
          : null
      if (!trace || (args.index !== undefined && args.index !== trace.index))
        return { isError: true, content: [{ type: 'text', text: 'Run or call not found.' }] }
      const result = desktopTrace(String(args.instance), trace)
      const text = JSON.stringify(result)
      if (Buffer.byteLength(text) > runtime.maxResultBytes)
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: 'Result exceeds the response limit. Open workflow_canvas to view the full call.',
            },
          ],
        }
      return { content: [{ type: 'text', text }], structuredContent: result }
    }
    if (name === 'workflow_studio') {
      const targetWf =
        typeof args.workflow === 'string' && args.workflow.trim() !== ''
          ? args.workflow.trim()
          : undefined
      const running = await ensureStudio()
      const listed = await runtime.repository.list()
      const runs = await runtime.runs.list(undefined, true)
      const focusName = targetWf ?? listed.workflows[0]?.name
      const loaded = focusName ? await runtime.repository.load(focusName) : null
      const studioUrl = running
        ? focusName
          ? `${running.url}/?workflow=${encodeURIComponent(focusName)}`
          : running.url
        : undefined

      const structured = {
        studioUrl: studioUrl ?? null,
        dataDir: runtime.dataDir,
        workflow: focusName ?? null,
        workflows: listed.workflows,
        runs,
        document: loaded?.document ?? null,
      }
      const lines = [
        `Workflow Studio ready (${listed.workflows.length} workflows, ${runs.length} runs).`,
        ...(studioUrl ? [`Live Web Canvas: ${studioUrl}`] : []),
        ...(focusName
          ? [`Focused workflow: ${focusName}`]
          : [
              'No workflows yet — use workflow_import_pack or jailbreak_workflow(action="create").',
            ]),
      ]
      return {
        content: [{ type: 'text', text: lines.join('\n') }],
        structuredContent: structured,
      }
    }

    if (name === 'workflow_import_pack') {
      const zipPath = typeof args.path === 'string' ? args.path : ''
      if (!zipPath) {
        return {
          isError: true,
          content: [{ type: 'text', text: '[invalid_args] path is required' }],
        }
      }
      const res = await runtime.importPackFile(zipPath, {
        ...(typeof args.name === 'string' ? { name: args.name } : {}),
        ...(args.mode === 'merge' || args.mode === 'new' ? { mode: args.mode } : {}),
        ...(args.skillConflict === 'overwrite' || args.skillConflict === 'skip'
          ? { skillConflict: args.skillConflict }
          : {}),
      })
      if (!res.ok) {
        return {
          isError: true,
          content: [{ type: 'text', text: `[${res.error.code}] ${res.error.message}` }],
        }
      }
      return {
        content: [
          {
            type: 'text',
            text: `Imported workflow "${res.result.name}" (${res.result.versions} version(s), ${res.result.skills.length} skill(s)).\n${JSON.stringify(res.result, null, 2)}`,
          },
        ],
        structuredContent: res.result,
      }
    }

    if (name === 'workflow_export_skill') {
      const workflow = typeof args.workflow === 'string' ? args.workflow : ''
      const skillName = typeof args.skillName === 'string' ? args.skillName : ''
      const description = typeof args.description === 'string' ? args.description : ''
      if (!workflow || !skillName || !description) {
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: '[invalid_args] workflow, skillName, and description are required',
            },
          ],
        }
      }
      const res = await runtime.exportWorkflowSkill({
        workflow,
        skillName,
        description,
        ...(typeof args.whenToUse === 'string' ? { whenToUse: args.whenToUse } : {}),
        ...(typeof args.version === 'number' ? { version: args.version } : {}),
        ...(typeof args.overwrite === 'boolean' ? { overwrite: args.overwrite } : {}),
        target: 'install',
      })
      if (!res.ok) {
        return {
          isError: true,
          content: [{ type: 'text', text: `[${res.error.code}] ${res.error.message}` }],
        }
      }
      return {
        content: [
          {
            type: 'text',
            text: `Exported workflow "${workflow}" as standalone skill "${skillName}".\n${JSON.stringify(res.result, null, 2)}`,
          },
        ],
        structuredContent: res.result,
      }
    }

    if (name === 'workflow_sync_skills') {
      const installed = await runtime.syncBuiltInSkills()
      return {
        content: [
          {
            type: 'text',
            text: `Synced ${installed.length} built-in workflow skills to ${runtime.skillsRoot}:\n${installed.map((s) => `- ${s.name}: ${s.path}`).join('\n')}`,
          },
        ],
        structuredContent: { skillsRoot: runtime.skillsRoot, installed },
      }
    }

    if (name === 'workflow_check_updates') {
      const force = args.force === true
      const overwriteSkills = args.overwriteSkills === true
      const installPack =
        typeof args.installPack === 'string' && args.installPack.trim() !== ''
          ? args.installPack.trim()
          : undefined

      if (installPack !== undefined) {
        const res = await runtime.installOfficialPack({
          name: installPack,
          overwriteSkills,
        })
        if (!res.ok) {
          return {
            isError: true,
            content: [{ type: 'text', text: `[${res.error.code}] ${res.error.message}` }],
          }
        }
        return {
          content: [
            {
              type: 'text',
              text: `${res.result.mode === 'merge' ? 'Updated' : 'Installed'} configured workflow pack "${res.result.name}" to v${res.result.version} (SHA-256 verified: ${res.result.sha256.slice(0, 12)}...).`,
            },
          ],
          structuredContent: res.result,
        }
      }

      const status = await runtime.checkUpdates({ force })
      if (args.installAll === true) {
        const includeNew = args.includeNew === true
        const targets = status.packs.filter(
          (p) => p.status === 'update_available' || (includeNew && p.status === 'not_installed'),
        )
        const applied = []
        const failed = []
        for (const pack of targets) {
          const res = await runtime.installOfficialPack({
            name: pack.name,
            overwriteSkills,
          })
          if (res.ok) applied.push(res.result)
          else failed.push({ name: pack.name, error: res.error })
        }
        const refreshed = await runtime.checkUpdates({ force: false })
        return {
          content: [
            {
              type: 'text',
              text:
                targets.length === 0
                  ? 'All installed configured workflow packs are already up to date.'
                  : `Updated ${applied.length}/${targets.length} configured workflow pack(s).${failed.length > 0 ? ` Failed: ${failed.map((f) => `${f.name} (${f.error.message})`).join(', ')}` : ''}`,
            },
          ],
          structuredContent: { applied, failed, status: refreshed },
          ...(failed.length > 0 ? { isError: true } : {}),
        }
      }

      const lines = [
        `Plugin: v${status.currentVersion}${status.plugin?.updateAvailable === true ? ` -> v${status.plugin.latestVersion} available (${status.plugin.releaseUrl})` : ' (up to date)'}`,
        `Official packs (${status.packs.length} total): ${status.updatablePackCount} updatable, ${status.newPackCount} not installed.`,
        ...status.packs.map(
          (p) =>
            `- ${p.name}: ${p.status} (local: ${p.localVersion === null ? 'none' : `v${p.localVersion}`}, remote: v${p.version})`,
        ),
        ...(status.error !== undefined ? [`Warning: ${status.error}`] : []),
      ]
      return {
        content: [{ type: 'text', text: lines.join('\n') }],
        structuredContent: status,
      }
    }

    throw Object.assign(new Error(`Unknown tool: ${name}`), { code: -32601 })
  }

  return {
    async handleRequest(req): Promise<JsonRpcResponse | null> {
      const id = req.id ?? null
      // JSON-RPC notifications have no id and expect no response.
      if (req.id === undefined && req.method.startsWith('notifications/')) {
        return null
      }

      try {
        switch (req.method) {
          case 'initialize': {
            const clientVersion =
              typeof req.params?.protocolVersion === 'string'
                ? req.params.protocolVersion
                : '2025-03-26'
            return {
              jsonrpc: '2.0',
              id,
              result: {
                protocolVersion: clientVersion,
                capabilities: {
                  tools: { listChanged: false },
                  resources: { subscribe: false, listChanged: false },
                },
                serverInfo: {
                  name: 'jailbreak-workflow',
                  version: pluginVersion(),
                },
              },
            }
          }

          case 'ping':
            return { jsonrpc: '2.0', id, result: {} }

          case 'tools/list':
            return { jsonrpc: '2.0', id, result: { tools } }

          case 'tools/call': {
            const toolName = typeof req.params?.name === 'string' ? req.params.name : ''
            const toolArgs =
              typeof req.params?.arguments === 'object' && req.params.arguments !== null
                ? (req.params.arguments as Record<string, unknown>)
                : {}
            const result = await callTool(toolName, toolArgs)
            return { jsonrpc: '2.0', id, result }
          }

          case 'resources/list':
            return { jsonrpc: '2.0', id, result: { resources } }

          case 'resources/read': {
            const uri = typeof req.params?.uri === 'string' ? req.params.uri : ''
            if (uri !== MCP_APP_RESOURCE_URI) {
              return {
                jsonrpc: '2.0',
                id,
                error: { code: -32602, message: `Unknown resource URI: ${uri}` },
              }
            }
            const running = await ensureStudio()
            const [listed, runs] = await Promise.all([
              runtime.repository.list(),
              runtime.runs.list(undefined, true),
            ])
            const workflows = listed.workflows.map((item) => ({
              ...item,
              edgeCount: item.edgeCount ?? 0,
            }))
            const pref = workflows[0]
            const loaded = pref ? await runtime.repository.load(pref.name) : null
            const html = renderStudioHtml({
              mode: 'mcp-app',
              ...(running ? { studioUrl: running.url } : {}),
              ...(pref ? { initialWorkflow: pref.name } : {}),
              initialData: {
                workflows,
                runs,
                workflow: pref?.name ?? null,
                document: loaded?.document ?? null,
              },
            })
            return {
              jsonrpc: '2.0',
              id,
              result: {
                contents: [
                  {
                    uri: MCP_APP_RESOURCE_URI,
                    mimeType: MCP_APP_MIME_TYPE,
                    text: html,
                    ...(running
                      ? { _meta: { ui: { csp: { connectDomains: [running.url] } } } }
                      : {}),
                  },
                ],
              },
            }
          }

          default:
            return {
              jsonrpc: '2.0',
              id,
              error: { code: -32601, message: `Method not found: ${req.method}` },
            }
        }
      } catch (err) {
        const code =
          typeof err === 'object' && err !== null && 'code' in err && typeof err.code === 'number'
            ? err.code
            : -32603
        return {
          jsonrpc: '2.0',
          id,
          error: {
            code,
            message: err instanceof Error ? err.message : String(err),
          },
        }
      }
    },

    async dispose(): Promise<void> {
      runtime.runs.models?.dispose()
      if (canvas) {
        await (await canvas).close()
        canvas = undefined
      }
      if (studio !== null) {
        await studio.close()
        studio = null
      }
    },
  }
}

/** Run the MCP server on process stdin/stdout (newline-delimited JSON-RPC 2.0). */
export async function runStdioMcpServer(
  runtime: UniversalRuntime,
  options: McpServerOptions = {},
): Promise<void> {
  await runtime.ensureReady()
  const handler = createUniversalMcpHandler(runtime, options)
  const rl = createInterface({ input: process.stdin, crlfDelay: Number.POSITIVE_INFINITY })

  const shutdown = async () => {
    rl.close()
    await handler.dispose()
  }
  process.once('SIGINT', () => void shutdown().finally(() => process.exit(0)))
  process.once('SIGTERM', () => void shutdown().finally(() => process.exit(0)))

  for await (const rawLine of rl) {
    const line = rawLine.trim()
    if (line === '') continue
    let req: JsonRpcRequest
    try {
      req = JSON.parse(line) as JsonRpcRequest
    } catch {
      const parseErr: JsonRpcResponse = {
        jsonrpc: '2.0',
        id: null,
        error: { code: -32700, message: 'Parse error' },
      }
      process.stdout.write(`${JSON.stringify(parseErr)}\n`)
      continue
    }
    const resp = await handler.handleRequest(req)
    if (resp !== null) {
      process.stdout.write(`${JSON.stringify(resp)}\n`)
    }
  }

  await handler.dispose()
}
