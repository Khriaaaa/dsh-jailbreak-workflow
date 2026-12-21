/** pnpm run build 后运行。隔离目录、真实回环 HTTP、1000 个工作流和千步分叉汇合。 */
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { createUniversalMcpHandler, createUniversalRuntime } from '../lib/universal.mjs'
import { modelHome } from '../src/host/models/catalog.ts'
import { openPage, waitFor } from './lib/cdp-session.mjs'

const root = await mkdtemp(join(tmpdir(), 'wf-scale-'))
const dataDir = join(root, 'data')
const rt = createUniversalRuntime({
  dataDir,
  workspaceDir: join(root, 'workspace'),
  skillsRoot: join(root, 'skills'),
})
const mcp = createUniversalMcpHandler(rt)
let count = 0,
  maxInput = 0,
  bad = 0
const server = createServer(async (req, res) => {
  let body = ''
  for await (const part of req) body += part
  const args = JSON.parse(body)
  const input = args.input ?? args.messages[0].content
  maxInput = Math.max(maxInput, input.length)
  const name = input.split('\n')[0]
  const n = Number(name.slice(1))
  const expected = n % 4 === 3 ? [n - 2, n - 1] : n % 4 === 2 ? [n - 2] : n ? [n - 1] : []
  const parents = input
    .split('\n\n')
    .slice(2)
    .map((s) => JSON.parse(s))
  if (
    parents.length !== expected.length ||
    !expected.every((p) =>
      parents.some((v) => v.from === `n${p}` && v.round === 1 && v.output === `result-${p}`),
    )
  )
    bad++
  count++
  res.setHeader('content-type', 'application/json')
  // 给浏览器一条有实际等待时间的汇合请求，验证跟随、高亮和两个进度值。
  if (page && n === 99) await delay(1800)
  const text = `result-${n}`
  res.end(
    JSON.stringify(
      args.input
        ? { output_text: text, usage: { input_tokens: 16, output_tokens: 4 } }
        : {
            choices: [{ message: { content: text } }],
            usage: { prompt_tokens: 16, completion_tokens: 4 },
          },
    ),
  )
})
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
let page
try {
  await rt.ensureReady()
  const baseUrl = `http://127.0.0.1:${server.address().port}/v1`
  const store = rt.runs.models.store
  const ids = []
  for (const api of ['chat', 'responses']) {
    const saved = await store.save({
      provider: 'local',
      name: api,
      api,
      modelId: api,
      baseUrl,
      key: randomUUID(),
    })
    ids.push(saved.profiles.at(-1).id)
  }
  const graph = { nodes: [], edges: [], viewport: { x: 12, y: 160, zoom: 1 } }
  const connect = (s, t) =>
    graph.edges.push({
      id: `n${s}->n${t}`,
      source: `n${s}`,
      target: `n${t}`,
      sourceHandle: null,
      targetHandle: null,
    })
  for (let i = 0; i < 1000; i++) {
    const j = i % 4
    graph.nodes.push({
      id: `n${i}`,
      type: 'wfNode',
      position: { x: (Math.floor(i / 4) * 3 + [0, 1, 1, 2][j]) * 290, y: [120, 0, 240, 120][j] },
      data: { label: `步骤 ${i + 1}`, prompt: `n${i}`, modelRef: ids[i % 2] },
    })
    if (j === 3) {
      connect(i - 2, i)
      connect(i - 1, i)
    } else if (i) connect(i - (j === 2 ? 2 : 1), i)
  }
  const wf = '1000-steps'
  await rt.repository.create(wf)
  const saved = await rt.repository.save(wf, graph, { baseHash: null })
  assert.ok(saved.ok, JSON.stringify(saved.error))
  const dir = join(dataDir, 'workflows')
  await mkdir(dir, { recursive: true })
  const tiny = JSON.stringify({
    ...graph,
    nodes: graph.nodes.slice(0, 4),
    edges: graph.edges.slice(0, 4),
  })
  await mkdir(join(dataDir, 'memories', 'notes'), { recursive: true })
  await writeFile(
    join(dataDir, 'memories', 'notes.json'),
    JSON.stringify({ type: 'step', name: 'Notes' }),
  )
  const fullCatalog = process.env.WL_SCALE_FULL === '1'
  const sample = fullCatalog ? JSON.stringify(graph) : tiny
  for (let i = 0; i < 1000; i += 20)
    await Promise.all(
      Array.from({ length: 20 }, (_, j) =>
        writeFile(join(dir, `flow-${i + j}.json`), sample.replace('步骤 1"', `文稿 ${i + j}"`)),
      ),
    )
  let start = Date.now()
  const catalog = await rt.repository.list()
  assert.equal(catalog.workflows.length, 1001)
  assert.ok(
    catalog.workflows.every(
      (entry) => !entry.invalid && (!fullCatalog || entry.nodeCount === 1000),
    ),
  )
  console.log(
    'catalog',
    catalog.workflows.length,
    'in',
    Date.now() - start,
    'ms, graph',
    graph.nodes.length,
    'steps',
    graph.edges.length,
    'edges',
  )
  start = Date.now()
  assert.equal((await rt.repository.list()).workflows.length, 1001)
  console.log('cached catalog', Date.now() - start, 'ms, all 1000 steps:', fullCatalog)
  const exec = async (name, args) =>
    (
      await mcp.handleRequest({
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: { name, arguments: args },
      })
    ).result
  if (process.env.DSH_CDP_PORT) {
    const { url } = (await exec('workflow_canvas', { workflow: wf })).structuredContent
    page = await openPage()
    await page.send('Emulation.setDeviceMetricsOverride', {
      width: 1440,
      height: 840,
      deviceScaleFactor: 1,
      mobile: false,
    })
    await page.send('Emulation.setLocaleOverride', { locale: 'zh-CN' })
    await page.send('Page.addScriptToEvaluateOnNewDocument', {
      source: "Object.defineProperty(navigator,'language',{get:()=> 'zh-CN'})",
    })
    start = Date.now()
    await page.send('Page.navigate', { url })
    await waitFor(
      page,
      'document.querySelectorAll("[data-testid=wl-step]").length > 0 && !!document.querySelector("[data-testid=wl-model-console]")',
      { timeoutMs: 30000 },
    )
    console.log('desktop canvas visible', Date.now() - start, 'ms')
    await delay(800)
    await mkdir('tests/runs/models', { recursive: true })
    const shot = async (label) =>
      writeFile(
        `tests/runs/models/${label}.png`,
        Buffer.from((await page.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'),
      )
    await shot('large')
    await page.evaluate('document.querySelector("[data-testid=wl-run-start]").click()')
    await waitFor(page, '!!document.querySelector("[data-testid=wl-model-progress] progress")', {
      timeoutMs: 30000,
    })
    await delay(1400)
    await waitFor(
      page,
      `(() => {
      const meter = document.querySelector('[data-testid=wl-model-progress] progress')
      const input = document.querySelector('[data-testid=wl-model-input]')?.innerText.split('\\n')[0]
      const node = document.querySelector('[data-id="' + input + '"]')?.getBoundingClientRect()
      const top = document.querySelector('[data-testid=wl-run-progress]')?.textContent
      return input === 'n99' && meter?.value === 99 && node && node.left >= 0 && node.right <= 1070 && top === '99/1000' && document.querySelector('[data-id="n99"]')?.innerText.includes('执行中')
    })()`,
      { timeoutMs: 30000, intervalMs: 100 },
    )
    await shot('large-running')
    console.log('UI errors', page.errors.slice(0, 3))
  }
  start = Date.now()
  const result = page
    ? { instance: await rt.runs.currentOf(rt.sessionId) }
    : (await exec('jailbreak_workflow', { action: 'compile', workflow: wf })).structuredContent
  assert.ok(result?.instance, JSON.stringify(result)?.slice(0, 600))
  const id = result.instance
  while (rt.runs.models.running(id)) {
    if (Date.now() - start > 180000) throw Error(`timeout, calls ${count}`)
    await delay(250)
  }
  const trace = await rt.runs.models.trace(id)
  assert.equal(trace.status, 'done', trace.error)
  assert.equal(trace.metrics.completed, 1000)
  assert.equal(
    trace.metrics.accounts.reduce((s, v) => s + v.tokens, 0),
    20000,
  )
  assert.equal(count, 1000)
  assert.equal(bad, 0)
  const status = (await exec('workflow_trace', { instance: id })).structuredContent
  assert.equal(status.call.output, 'result-999')
  assert.equal(status.call.sources.length, 2)
  if (page) {
    await waitFor(
      page,
      'document.querySelector("[data-testid=wl-model-progress] progress")?.value === 1000',
      { timeoutMs: 15000 },
    )
    assert.deepEqual(page.errors.slice(0, 3), [])
  }
  const view = await rt.runs.view(id, rt.sessionId)
  assert.equal(view.result?.summary.done, 1000)
  console.log(
    'PASS',
    JSON.stringify({
      calls: count,
      ms: trace.metrics.endedAt - trace.metrics.startedAt,
      invalidHandoffs: bad,
      maxInput,
      memoryMiB: Math.round(process.memoryUsage().rss / 1048576),
      peakRssMiB: Math.round(process.resourceUsage().maxRSS / 1024),
    }),
  )
  // 两个独立命令行进程共享目录。再从第三个进程通过 stdio MCP 查第一个实例的历史。
  const cli = (args, lines = []) =>
    new Promise((resolve, reject) => {
      const child = execFile(
        process.execPath,
        [
          'lib/cli.mjs',
          ...args,
          '--data-dir',
          dataDir,
          '--workspace',
          join(root, 'workspace'),
          '--skills-dir',
          join(root, 'skills'),
        ],
        { windowsHide: true, timeout: 30000 },
        (error, stdout) =>
          error
            ? reject(error)
            : resolve(
                stdout
                  .trim()
                  .split(/\r?\n/u)
                  .map((s) => JSON.parse(s)),
              ),
      )
      child.stdin.end(lines.map((line) => `${JSON.stringify(line)}\n`).join(''))
    })
  if (fullCatalog) {
    await writeFile(join(dir, 'flow-0.json'), tiny)
    await writeFile(join(dir, 'flow-1.json'), tiny)
  }
  const [[one], [two]] = await Promise.all([cli(['run', 'flow-0']), cli(['run', 'flow-1'])])
  assert.notEqual(one.instance, two.instance)
  assert.equal(one.status, 'done')
  assert.equal(two.call.output, 'result-3')
  assert.equal(count, 1008)
  const [detail] = await cli(['trace', two.instance, '--index', '0'])
  assert.equal(detail.call.output, 'result-0')
  const [init, lookup] = await cli(
    ['mcp', '--no-http'],
    [
      { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26' } },
      {
        jsonrpc: '2.0',
        id: 2,
        method: 'tools/call',
        params: { name: 'workflow_trace', arguments: { instance: one.instance, index: 3 } },
      },
    ],
  )
  assert.equal(init.result.protocolVersion, '2025-03-26')
  assert.equal(lookup.result.structuredContent.call.output, 'result-3')
  assert.equal(lookup.result.structuredContent.call.input, undefined)
  assert.equal((await rt.runs.list(undefined, true)).length, 3)
  assert.equal(bad, 0)
  console.log('PASS CLI concurrent runs, CLI trace, stdio MCP trace')
} catch (e) {
  if (page)
    console.error(
      page.errors.slice(0, 3),
      await page.evaluate('document.body.innerText.slice(0,500)'),
    )
  throw e
} finally {
  page?.close()
  await mcp.dispose()
  server.closeAllConnections()
  server.close()
  await rm(root, { recursive: true, force: true })
  await rm(modelHome(dataDir), { recursive: true, force: true })
}
