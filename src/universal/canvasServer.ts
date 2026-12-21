/** 桌面 Agent 的本机画布。和 Studio 分开监听，画布写操作仅允许来自自身页面。 */
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { dispatch, fail, type RpcDeps } from '../host/rpc.ts'
import { pluginVersion } from '../host/version.ts'
import { WORKFLOW_ENDPOINTS } from '../shared/wire.ts'
import type { UniversalRuntime } from './runtime.ts'

const page = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Workflow · 模型控制台</title>
<style>html,body,#root{height:100%;margin:0;overflow:hidden}html{font:14px system-ui,sans-serif;color-scheme:light dark}body{display:flex}#root{flex:1;min-width:0}button,input,textarea,select{font:inherit}</style>
</head><body><main id="root"></main><script type="module" src="/canvas.js"></script></body></html>`

export async function startCanvasServer(runtime: UniversalRuntime, port = 0) {
  await runtime.ensureReady()
  const deps: RpcDeps = {
    repository: runtime.repository,
    dataDir: () => runtime.dataDir,
    limits: () => ({ maxNodes: runtime.maxNodes, saveDebounceMs: 400 }),
    runs: runtime.runs,
    config: {
      port: () => undefined,
      live: () => ({
        dataDir: runtime.dataDir,
        maxNodes: runtime.maxNodes,
        saveDebounceMs: 400,
        maxResultBytes: runtime.maxResultBytes,
        installSkill: false,
        checkUpdates: true,
      }),
    },
    pack: { skillsRoot: runtime.skillsRoot, plugin: pluginVersion() },
  }
  let origin = ''
  let script: Buffer | undefined
  const server = createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; frame-ancestors 'none'; base-uri 'none'; object-src 'none'",
    )
    res.setHeader('Referrer-Policy', 'no-referrer')
    if (`http://${req.headers.host}` !== origin) {
      res.writeHead(403).end()
      return
    }
    try {
      const path = req.url?.split('?')[0]
      if (req.method === 'GET' && path === '/') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(page)
        return
      }
      if (req.method === 'GET' && path === '/canvas.js') {
        script ??= await readFile(
          new URL(
            import.meta.url.includes('/src/universal/') ? '../../lib/canvas.js' : './canvas.js',
            import.meta.url,
          ),
        )
        res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' }).end(script)
        return
      }
      if (req.method !== 'POST' || path !== '/canvas-api') {
        res.writeHead(404).end()
        return
      }
      if (
        req.headers.origin !== origin ||
        req.headers['x-workflow-canvas'] !== '1' ||
        req.headers['content-type'] !== 'application/json'
      ) {
        res.writeHead(403).end()
        return
      }
      const chunks: Buffer[] = []
      let size = 0
      for await (const chunk of req) {
        size += chunk.length
        if (size > 32 * 1024 * 1024) {
          res.writeHead(413).end()
          return
        }
        chunks.push(chunk)
      }
      const data = JSON.parse(Buffer.concat(chunks).toString('utf8'))
      const endpoint = WORKFLOW_ENDPOINTS.find((name) => name === data?.endpoint)
      if (!endpoint || !data.args || typeof data.args !== 'object' || Array.isArray(data.args)) {
        res.writeHead(400).end()
        return
      }
      const args = data.args
      if (args.session !== undefined) args.session = runtime.sessionId
      if (endpoint === 'run/start') {
        args.cwd = runtime.workspaceDir
        if (args.direct !== true) {
          res.writeHead(400).end()
          return
        }
      }
      const result = await dispatch(deps, endpoint, args).catch((e: unknown) =>
        fail('internal', e instanceof Error ? e.message : '操作未完成'),
      )
      res
        .writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' })
        .end(JSON.stringify(result))
    } catch {
      res.writeHead(400).end()
    }
  })
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, '127.0.0.1', () => resolve())
  })
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('本机画布启动失败。')
  origin = `http://127.0.0.1:${address.port}`
  return {
    url: origin,
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve())
        server.closeAllConnections()
      }),
  }
}
