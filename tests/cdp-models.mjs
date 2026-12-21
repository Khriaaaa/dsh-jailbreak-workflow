/** 产品画布的模型控制台，使用独立的 DSH 家目录和本机假服务。 */
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { modelHome } from '../src/host/models/catalog.ts'
import { bootToCanvas, setReactInput } from './lib/canvas-harness.mjs'
import { openPage, waitFor } from './lib/cdp-session.mjs'
import { rpc } from './lib/web-session.mjs'
import { installShotsCookie, SHOTS_SESSION_TITLE, startShotsEnv } from './support/shots-env.mjs'

const root = await mkdtemp(join(tmpdir(), 'wl-model-test-'))
const dataDir = join(root, 'data')
const name = '文案校对'
const calls = []
const server = createServer(async (req, res) => {
  let text = ''
  for await (const part of req) text += part
  calls.push({ url: req.url, body: JSON.parse(text) })
  res.setHeader('content-type', 'application/json')
  await delay(1800)
  res.end(
    JSON.stringify(
      req.url.endsWith('/responses')
        ? { output_text: '校对完成，标题简洁。', usage: { input_tokens: 72, output_tokens: 12 } }
        : {
            choices: [{ message: { content: '春日散步指南' } }],
            usage: { prompt_tokens: 18, completion_tokens: 6 },
          },
    ),
  )
})
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
let env, page
const shot = async (label) => {
  const result = await page.send('Page.captureScreenshot', { format: 'png' })
  await mkdir('tests/runs/models', { recursive: true })
  await writeFile(join('tests/runs/models', `${label}.png`), Buffer.from(result.data, 'base64'))
}
try {
  env = await startShotsEnv({
    home: join(root, 'home'),
    dataDir,
    workspaceDir: join(root, 'workspace'),
    theme: 'light',
  })
  const initialHostCalls = env.mock.requests.length
  await rpc('graph/create', { name })
  const { hash } = await rpc('graph/load', { name })
  const step = (id, label, prompt, x) => ({
    id,
    type: 'wfNode',
    position: { x, y: 200 },
    data: { label, prompt },
  })
  await rpc('graph/save', {
    name,
    baseHash: hash,
    document: {
      nodes: [
        step('draft', '拟定标题', '为春游活动拟定标题。', 200),
        step('review', '校对', '检查标题是否简洁。', 510),
      ],
      edges: [
        {
          id: 'draft->review',
          source: 'draft',
          target: 'review',
          sourceHandle: null,
          targetHandle: null,
        },
      ],
      viewport: { x: 0, y: 0, zoom: 1 },
    },
  })
  page = await openPage()
  await installShotsCookie(page, env.base, env.cookie)
  await page.send('Emulation.setLocaleOverride', { locale: 'zh-CN' })
  await page.send('Page.addScriptToEvaluateOnNewDocument', {
    source:
      "Object.defineProperty(navigator,'language',{get:()=> 'zh-CN'}); Object.defineProperty(navigator,'languages',{get:()=> ['zh-CN','zh']});",
  })
  const boot = () =>
    bootToCanvas(page, name, { width: 1480, height: 840, sessionTitle: SHOTS_SESSION_TITLE })
  await boot()
  const test = (id) => `[data-testid="${id}"]`
  const click = async (selector) => {
    await waitFor(page, `!!document.querySelector(${JSON.stringify(selector)})`)
    await page.evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`)
    await delay(90)
  }
  const choose = (selector, value) =>
    page.evaluate(
      `(()=>{const el=document.querySelector(${JSON.stringify(selector)});el.value=${JSON.stringify(value)};el.dispatchEvent(new Event("change",{bubbles:true}))})()`,
    )
  const ids = []
  for (const [api, title] of [
    ['chat', '标题助手'],
    ['responses', '校对助手'],
  ]) {
    await click(test('wl-model-add'))
    const form = test('wl-model-editor')
    for (const [field, value] of Object.entries({
      name: title,
      provider: 'Local',
      modelId: `local-${api}`,
      baseUrl: `http://127.0.0.1:${server.address().port}/${api}/v1`,
      key: randomUUID(),
    })) {
      await setReactInput(page, `${form} input[name="${field}"]`, value)
    }
    await choose(`${form} select[name="api"]`, api)
    await click(test('wl-model-save'))
    await waitFor(page, `!document.querySelector(${JSON.stringify(form)})`)
    ids.push((await rpc('models/list', {})).profiles.at(-1).id)
  }
  await click(test('wl-model-accounts'))
  await waitFor(page, '!!document.querySelector("[data-testid=wl-chatgpt-login]")')
  await shot('accounts')
  await click(test('wl-cockpit'))
  assert.deepEqual(
    await page.evaluate(
      `(() => {const f = document.querySelector('[data-testid=wl-model-editor]'); return [f.elements.provider.value, f.elements.api.value, f.elements.key.type, f.elements.key.value]})()`,
    ),
    ['Cockpit Tools', 'responses', 'password', ''],
  )
  await click(`${test('wl-model-editor')} button[type="button"]`)
  await click(test('wl-model-edit'))
  assert.equal(
    await page.evaluate(
      'document.querySelector("[data-testid=wl-model-editor] input[name=key]").value',
    ),
    '',
  )
  await shot('edit')
  await click(test('wl-model-save'))
  await waitFor(page, '!document.querySelector("[data-testid=wl-model-editor]")')
  const selectStep = (id) => `[data-id="${id}"] ${test('wl-step-model')}`
  const current = () =>
    page.evaluate(
      `Array.from(document.querySelectorAll(${JSON.stringify(test('wl-step-model'))}),el=>el.value)`,
    )
  assert.deepEqual(await current(), ['', ''])
  await choose(selectStep('draft'), ids[0])
  await delay(150)
  assert.deepEqual(await current(), [ids[0], ''])
  await click(`[data-id="review"] ${test('wl-step')}`)
  await page.evaluate(
    `document.querySelectorAll(${JSON.stringify(test('wl-model-bind'))})[1].click()`,
  )
  await delay(1000)
  assert.deepEqual(
    (await rpc('graph/load', { name })).document.nodes.map((n) => n.data.modelRef),
    ids,
  )
  await boot()
  await delay(600)
  assert.deepEqual(await current(), ids)
  await shot('canvas')
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 690,
    height: 780,
    deviceScaleFactor: 1,
    mobile: false,
  })
  await delay(500)
  const bounds = await page.evaluate(
    '["wl-root","wl-model-console"].map(id=>document.querySelector("[data-testid="+id+"]").getBoundingClientRect().toJSON())',
  )
  assert.ok(Math.abs(bounds[0].right - bounds[1].right) <= 13 && bounds[1].top - bounds[0].top < 85)
  await shot('narrow')
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 1480,
    height: 840,
    deviceScaleFactor: 1,
    mobile: false,
  })
  await click(test('wl-run-start'))
  await waitFor(
    page,
    'document.querySelector("[data-testid=wl-model-input]")?.textContent.includes("拟定标题")',
  )
  await waitFor(
    page,
    'document.querySelector("[data-testid=wl-model-progress] progress")?.value === 1',
  )
  await shot('running')
  await waitFor(
    page,
    'document.querySelector("[data-testid=wl-model-output]")?.textContent.includes("校对完成")',
  )
  await delay(450)
  await waitFor(
    page,
    'document.querySelector("[data-testid=wl-model-progress] progress")?.value === 2',
  )
  await shot('run')
  const txt = (id) => page.evaluate(`document.querySelector('[data-testid="${id}"]').innerText`)
  assert.match(await txt('wl-model-totals'), /108 Token/)
  assert.match(await txt('wl-model-performance'), /72 \/ 12/)
  await click('[data-testid="wl-model-calls"] button')
  await waitFor(
    page,
    'document.querySelector("[data-testid=wl-model-performance]")?.innerText.includes("18 / 6")',
  )
  assert.match(await txt('wl-model-progress'), /100%/)
  await click(test('wl-model-accounts'))
  assert.match(await txt('wl-model-progress'), /100%/)
  assert.match(await txt('wl-account-usage'), /24 Token/)
  await shot('usage')
  assert.deepEqual(
    calls.map((c) => [c.url, c.body.model]),
    [
      ['/chat/v1/chat/completions', 'local-chat'],
      ['/responses/v1/responses', 'local-responses'],
    ],
  )
  assert.ok(calls[1].body.input.includes('春日散步指南'))
  assert.equal(env.mock.requests.length, initialHostCalls)
  console.log('PASS · 独立绑定、刷新、窄屏贴右、两步调用和结果交接，宿主没有新请求。')
} catch (error) {
  if (page) {
    await shot('debug')
    console.error(await page.evaluate('document.body.innerText.slice(-650)'))
  }
  throw error
} finally {
  page?.close()
  server.closeAllConnections()
  server.close()
  await env?.stop()
  if (!env?.adoptedWorkspace) await rm(root, { recursive: true, force: true })
  await rm(modelHome(dataDir), { recursive: true, force: true })
}
