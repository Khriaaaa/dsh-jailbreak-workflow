import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { Response, SidecarApp } from 'sidecar_sdk'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

function resolveUniversalEntry() {
  const bindingFile = path.join(__dirname, 'source.json')
  if (fs.existsSync(bindingFile)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(bindingFile, 'utf8'))
      if (parsed?.universalEntry && fs.existsSync(parsed.universalEntry)) {
        return parsed.universalEntry
      }
    } catch {
      /* fallback below */
    }
  }
  const bundledCandidate = path.resolve(__dirname, '..', '..', 'runtime', 'universal.mjs')
  if (fs.existsSync(bundledCandidate)) return bundledCandidate
  const repoCandidate = path.resolve(__dirname, '..', '..', '..', '..', 'lib', 'universal.mjs')
  if (fs.existsSync(repoCandidate)) return repoCandidate
  return null
}

const entryPath = resolveUniversalEntry()
const mod = entryPath
  ? await import(pathToFileURL(entryPath).href)
  : await import('@minglink/dsh-jailbreak-workflow/universal')

const { createUniversalRuntime, renderStudioHtml } = mod
const runtime = createUniversalRuntime()
await runtime.ensureReady()

function jsonResp(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    contentType: 'application/json',
  })
}

const app = new SidecarApp()

app.page('/', async () => renderStudioHtml({ mode: 'web' }))

const handleList = async () => {
  const [listed, runs] = await Promise.all([
    runtime.repository.list(),
    runtime.runs.list(undefined, true),
  ])
  const workflows = listed.workflows.map((item) => ({
    ...item,
    edgeCount: item.edgeCount ?? 0,
  }))
  return jsonResp({ workflows, templates: listed.templates, runs, dataDir: runtime.dataDir })
}

const handleGet = async (data) => {
  const name = typeof data?.name === 'string' ? data.name : ''
  const loaded = await runtime.repository.load(name)
  if (!loaded.exists) return jsonResp({ error: { code: 'not_found', message: `Workflow ${name} not found` } }, 404)
  return jsonResp(loaded)
}

const handlePlan = async (data) => {
  const name = typeof data?.name === 'string' ? data.name : ''
  const compiled = await runtime.callTool({ action: 'compile', workflow: name, full: true })
  return jsonResp(compiled)
}

const handleRun = async (data) => {
  const id = typeof data?.id === 'string' ? data.id : ''
  const state = await runtime.callTool({ action: 'state', instance: id })
  return jsonResp(state)
}

const handlePositions = async (data) => {
  const workflow = typeof data?.workflow === 'string' ? data.workflow : ''
  const positions = data?.positions && typeof data.positions === 'object' ? data.positions : null
  if (!workflow || !positions) {
    return jsonResp({ error: { code: 'invalid_args', message: 'workflow and positions are required' } }, 400)
  }
  const loaded = await runtime.repository.load(workflow)
  if (!loaded.exists || !loaded.loadable || !loaded.document) {
    return jsonResp({ error: { code: 'not_found', message: `Workflow ${workflow} not found` } }, 404)
  }
  const nextNodes = loaded.document.nodes.map((node) => {
    const pos = positions[node.id]
    if (pos && typeof pos.x === 'number' && Number.isFinite(pos.x) && typeof pos.y === 'number' && Number.isFinite(pos.y)) {
      return { ...node, position: { x: Math.round(pos.x), y: Math.round(pos.y) } }
    }
    return node
  })
  const saved = await runtime.repository.save(
    workflow,
    { ...loaded.document, nodes: nextNodes },
    { baseHash: loaded.hash },
  )
  if (!saved.ok) return jsonResp({ error: saved.error }, 409)
  return jsonResp({ ok: true, hash: saved.result.hash })
}

const handleUpdates = async (data) => {
  const force = data?.force === '1' || data?.force === 'true' || data?.force === true
  const status = await runtime.checkUpdates({ force })
  return jsonResp(status)
}

const handleUpdateInstall = async (data) => {
  const name = typeof data?.name === 'string' ? data.name.trim() : ''
  if (!name) {
    return jsonResp({ error: { code: 'invalid_args', message: 'name is required' } }, 400)
  }
  const outcome = await runtime.installOfficialPack({
    name,
    ...(data?.overwriteSkills === true ? { overwriteSkills: true } : {}),
  })
  if (!outcome.ok) {
    return jsonResp({ error: outcome.error }, outcome.error.code === 'not_found' ? 404 : 400)
  }
  return jsonResp({ ok: true, ...outcome.result })
}

const handleTool = async (data) => {
  if (!data || typeof data !== 'object' || typeof data.action !== 'string') {
    return jsonResp({ error: { code: 'invalid_args', message: 'action is required' } }, 400)
  }
  const result = await runtime.callTool(data)
  return jsonResp(result)
}

// Register both with and without /api prefix to match SidecarApp routing conventions.
app.api('/wf-list', handleList, 'GET')
app.api('/api/wf-list', handleList, 'GET')
app.api('/wf-get', handleGet, 'GET')
app.api('/api/wf-get', handleGet, 'GET')
app.api('/wf-plan', handlePlan, 'GET')
app.api('/api/wf-plan', handlePlan, 'GET')
app.api('/wf-run', handleRun, 'GET')
app.api('/api/wf-run', handleRun, 'GET')
app.api('/updates', handleUpdates, 'GET')
app.api('/api/updates', handleUpdates, 'GET')
app.api('/updates/install', handleUpdateInstall, 'POST')
app.api('/api/updates/install', handleUpdateInstall, 'POST')
app.api('/wf-positions', handlePositions, 'POST')
app.api('/api/wf-positions', handlePositions, 'POST')
app.api('/tool', handleTool, 'POST')
app.api('/api/tool', handleTool, 'POST')

app.run()
