/**
 * Lightweight Local HTTP + SSE Visual Workflow Studio Server.
 *
 * Serves the interactive Workflow Studio UI and live REST/SSE endpoints so
 * Claude Code, OpenAI Codex, Grok, Cursor, and Antigravity users can view and
 * inspect workflows and live run states in real time.
 *
 * Zero external server dependencies — built directly on `node:http`.
 *
 * @module @minglink/dsh-jailbreak-workflow/universal/studioServer
 */

import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import type { WorkflowToolArgs } from '../host/tool/handler.ts'
import type { StudioChangeEvent, UniversalRuntime } from './runtime.ts'
import { renderStudioHtml } from './studioHtml.ts'

export interface StudioServerOptions {
  host?: string
  port?: number
  /** Extra browser origins allowed to call the local Studio API. Defaults to same-origin + `ALLOWED_ORIGINS`. */
  allowedOrigins?: readonly string[]
}

export interface RunningStudioServer {
  readonly url: string
  readonly port: number
  readonly host: string
  close(): Promise<void>
}

function parseOriginAllowlist(raw: string | undefined): string[] {
  if (!raw) return []
  const out: string[] = []
  for (const part of raw.split(',')) {
    const trimmed = part.trim()
    if (!trimmed || trimmed === '*') continue
    try {
      const parsed = new URL(trimmed)
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        out.push(parsed.origin)
      }
    } catch {
      // Ignore malformed origin entries.
    }
  }
  return out
}

function corsHeaders(
  origin: string | undefined,
  allowed: ReadonlySet<string>,
): Record<string, string> {
  if (origin && allowed.has(origin)) {
    return {
      'Access-Control-Allow-Origin': origin,
      Vary: 'Origin',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    }
  }
  return { Vary: 'Origin' }
}

function sendJson(
  res: ServerResponse,
  status: number,
  body: unknown,
  cors: Record<string, string>,
): void {
  const payload = JSON.stringify(body)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    ...cors,
    'Cache-Control': 'no-store',
  })
  res.end(payload)
}

async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = []
  let total = 0
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    total += buf.length
    if (total > 4 * 1024 * 1024) throw new Error('Request body too large')
    chunks.push(buf)
  }
  const text = Buffer.concat(chunks).toString('utf8').trim()
  return text === '' ? {} : JSON.parse(text)
}

export async function startStudioServer(
  runtime: UniversalRuntime,
  options: StudioServerOptions = {},
): Promise<RunningStudioServer> {
  await runtime.ensureReady()
  const host = options.host ?? '127.0.0.1'
  const requestedPort = options.port ?? 0
  const sseClients = new Set<ServerResponse>()

  const onChange = (event: StudioChangeEvent) => {
    const frame = `data: ${JSON.stringify(event)}\n\n`
    for (const client of sseClients) {
      try {
        client.write(frame)
      } catch {
        sseClients.delete(client)
      }
    }
  }
  runtime.events.on('change', onChange)

  const allowed = new Set<string>([
    ...parseOriginAllowlist(process.env.ALLOWED_ORIGINS),
    ...(options.allowedOrigins ? parseOriginAllowlist(options.allowedOrigins.join(',')) : []),
  ])

  const server: Server = createServer(async (req, res) => {
    const origin = typeof req.headers.origin === 'string' ? req.headers.origin : undefined
    const cors = corsHeaders(origin, allowed)
    const reply = (status: number, body: unknown) => sendJson(res, status, body, cors)
    try {
      if (req.method === 'OPTIONS') {
        if (origin && !allowed.has(origin)) {
          res.writeHead(403, { Vary: 'Origin' })
          res.end()
          return
        }
        res.writeHead(204, cors)
        res.end()
        return
      }

      if (req.method === 'POST' && origin && !allowed.has(origin)) {
        reply(403, { error: { code: 'forbidden', message: 'Origin not allowed' } })
        return
      }

      const url = new URL(req.url ?? '/', `http://${host}`)
      const pathname = url.pathname

      if (req.method === 'GET' && pathname === '/') {
        const initialWorkflow = url.searchParams.get('workflow') ?? undefined
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
        res.end(
          renderStudioHtml({
            mode: 'web',
            ...(initialWorkflow ? { initialWorkflow } : {}),
          }),
        )
        return
      }

      if (req.method === 'GET' && pathname === '/healthz') {
        reply(200, { ok: true, dataDir: runtime.dataDir })
        return
      }

      if (req.method === 'GET' && pathname === '/api/events') {
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
          ...cors,
        })
        res.write(
          `data: ${JSON.stringify({ kind: 'connected', at: new Date().toISOString() })}\n\n`,
        )
        sseClients.add(res)
        req.on('close', () => {
          sseClients.delete(res)
        })
        return
      }

      if (req.method === 'GET' && (pathname === '/api/workflows' || pathname === '/api/wf-list')) {
        const [listed, runs] = await Promise.all([
          runtime.repository.list(),
          runtime.runs.list(undefined, true),
        ])
        const workflows = listed.workflows.map((item) => ({
          ...item,
          edgeCount: item.edgeCount ?? 0,
        }))
        reply(200, {
          workflows,
          templates: listed.templates,
          runs,
          dataDir: runtime.dataDir,
        })
        return
      }

      if (req.method === 'GET' && pathname === '/api/wf-get') {
        const workflow = url.searchParams.get('name') ?? ''
        const loaded = await runtime.repository.load(workflow)
        if (!loaded.exists) {
          reply(404, {
            error: { code: 'not_found', message: `Workflow ${workflow} not found` },
          })
          return
        }
        reply(200, loaded)
        return
      }

      if (req.method === 'GET' && pathname === '/api/wf-plan') {
        const workflow = url.searchParams.get('name') ?? ''
        const compiled = await runtime.callTool({ action: 'compile', workflow, full: true })
        reply(200, compiled)
        return
      }

      if (req.method === 'GET' && pathname === '/api/wf-run') {
        const id = url.searchParams.get('id') ?? ''
        const state = await runtime.callTool({ action: 'state', instance: id })
        reply(200, state)
        return
      }

      const planMatch = /^\/api\/workflows\/([^/]+)\/plan$/u.exec(pathname)
      if (req.method === 'GET' && planMatch?.[1] !== undefined) {
        const workflow = decodeURIComponent(planMatch[1])
        const compiled = await runtime.callTool({
          action: 'compile',
          workflow,
          full: true,
        })
        reply(200, compiled)
        return
      }

      const wfMatch = /^\/api\/workflows\/([^/]+)$/u.exec(pathname)
      if (req.method === 'GET' && wfMatch?.[1] !== undefined) {
        const workflow = decodeURIComponent(wfMatch[1])
        const loaded = await runtime.repository.load(workflow)
        if (!loaded.exists) {
          reply(404, {
            error: { code: 'not_found', message: `Workflow ${workflow} not found` },
          })
          return
        }
        reply(200, loaded)
        return
      }

      if (req.method === 'GET' && pathname === '/api/runs') {
        const runs = await runtime.runs.list(undefined, true)
        reply(200, { runs })
        return
      }

      const runMatch = /^\/api\/runs\/([^/]+)$/u.exec(pathname)
      if (req.method === 'GET' && runMatch?.[1] !== undefined) {
        const id = decodeURIComponent(runMatch[1])
        const state = await runtime.callTool({ action: 'state', instance: id })
        reply(200, state)
        return
      }

      if (req.method === 'GET' && pathname === '/api/updates') {
        const forceParam = url.searchParams.get('force')
        const force = forceParam === '1' || forceParam === 'true'
        const status = await runtime.checkUpdates({ force })
        reply(200, status)
        return
      }

      if (req.method === 'POST' && pathname === '/api/updates/install') {
        const body = (await readJsonBody(req)) as {
          name?: unknown
          overwriteSkills?: unknown
        }
        const name = typeof body?.name === 'string' ? body.name.trim() : ''
        if (!name) {
          reply(400, { error: { code: 'invalid_args', message: 'name is required' } })
          return
        }
        const outcome = await runtime.installOfficialPack({
          name,
          ...(body.overwriteSkills === true ? { overwriteSkills: true } : {}),
        })
        if (!outcome.ok) {
          reply(outcome.error.code === 'not_found' ? 404 : 400, { error: outcome.error })
          return
        }
        reply(200, { ok: true, ...outcome.result })
        return
      }

      if (req.method === 'POST' && pathname === '/api/wf-positions') {
        const body = (await readJsonBody(req)) as {
          workflow?: unknown
          positions?: unknown
        }
        const workflow = typeof body?.workflow === 'string' ? body.workflow : ''
        const positions =
          body?.positions !== null && typeof body?.positions === 'object'
            ? (body.positions as Record<string, { x?: unknown; y?: unknown }>)
            : null
        if (!workflow || positions === null) {
          reply(400, {
            error: { code: 'invalid_args', message: 'workflow and positions are required' },
          })
          return
        }
        const loaded = await runtime.repository.load(workflow)
        if (!loaded.exists || !loaded.loadable || loaded.document === null) {
          reply(404, {
            error: { code: 'not_found', message: `Workflow ${workflow} not found` },
          })
          return
        }
        const nextNodes = loaded.document.nodes.map((node) => {
          const pos = positions[node.id]
          if (
            pos !== undefined &&
            typeof pos.x === 'number' &&
            Number.isFinite(pos.x) &&
            typeof pos.y === 'number' &&
            Number.isFinite(pos.y)
          ) {
            return { ...node, position: { x: Math.round(pos.x), y: Math.round(pos.y) } }
          }
          return node
        })
        const saved = await runtime.repository.save(
          workflow,
          { ...loaded.document, nodes: nextNodes },
          { baseHash: loaded.hash },
        )
        if (!saved.ok) {
          reply(409, { error: saved.error })
          return
        }
        reply(200, { ok: true, hash: saved.result.hash })
        return
      }

      if (req.method === 'POST' && pathname === '/api/tool') {
        const body = (await readJsonBody(req)) as WorkflowToolArgs
        if (!body || typeof body !== 'object' || typeof body.action !== 'string') {
          reply(400, { error: { code: 'invalid_args', message: 'action is required' } })
          return
        }
        // 旧版 Studio 只提供预览，不能通过跨域工具入口触发账号计费。
        if (body.action === 'compile' && body.full !== true) {
          reply(400, {
            error: { code: 'blocked', message: 'Use workflow_canvas or MCP for execution.' },
          })
          return
        }
        const result = await runtime.callTool(body)
        reply(200, result)
        return
      }

      reply(404, { error: { code: 'not_found', message: `Unknown route: ${pathname}` } })
    } catch (err) {
      reply(500, {
        error: {
          code: 'io_error',
          message: err instanceof Error ? err.message : String(err),
        },
      })
    }
  })

  await new Promise<void>((resolveListen, rejectListen) => {
    server.once('error', rejectListen)
    server.listen(requestedPort, host, () => {
      server.off('error', rejectListen)
      resolveListen()
    })
  })

  const addr = server.address() as AddressInfo
  const url = `http://${host}:${addr.port}`
  allowed.add(url)
  if (host === '127.0.0.1' || host === 'localhost') {
    allowed.add(`http://127.0.0.1:${addr.port}`)
    allowed.add(`http://localhost:${addr.port}`)
  }

  return {
    url,
    port: addr.port,
    host,
    async close(): Promise<void> {
      runtime.events.off('change', onChange)
      for (const client of sseClients) {
        try {
          client.end()
        } catch {}
      }
      sseClients.clear()
      await new Promise<void>((resolveClose) => {
        server.close(() => resolveClose())
      })
    },
  }
}
