import { randomUUID } from 'node:crypto'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { createServer, type Server } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { exportJWK, generateKeyPair, SignJWT } from 'jose'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ModelStore, normalizeBase } from '../../src/host/models/catalog.ts'
import { ModelExecutor } from '../../src/host/models/executor.ts'
import { infer, modelUsage } from '../../src/host/models/inference.ts'
import { RunService } from '../../src/host/runs/service.ts'
import { snapshotFile } from '../../src/host/runs/store.ts'
import { readDocument, writeDocument } from '../../src/shared/model.ts'
import { type ModelProfile, OPENAI_BASE } from '../../src/shared/models.ts'
import type { WorkflowDocument, WorkflowEdge } from '../../src/shared/types.ts'

function required<T>(value: T | null | undefined): T {
  if (value == null) throw new Error('Missing fixture')
  return value
}

let root: string, store: ModelStore, executor: ModelExecutor, runs: RunService
let server: Server, chat: ModelProfile, responses: ModelProfile
const calls: { path?: string; auth?: string; body: Record<string, unknown> }[] = []
const firstKey = randomUUID(),
  secondKey = randomUUID()
const node = (id: string, modelRef?: string) => ({
  id,
  type: 'wfNode' as const,
  position: { x: 1, y: 2 },
  data: { prompt: `do ${id}`, modelRef },
})
const edge = (source: string, target: string, when?: string): WorkflowEdge => ({
  id: `${source}->${target}${when ? `#${when}` : ''}`,
  source,
  target,
  sourceHandle: null,
  targetHandle: null,
  ...(when ? { data: { when } } : {}),
})
const graph = (): WorkflowDocument => ({
  nodes: [node('z', chat.id), node('a', responses.id)],
  edges: [edge('z', 'a')],
  viewport: { x: 0, y: 0, zoom: 1 },
})
const start = async (document: WorkflowDocument, onlyStep?: string) => {
  const outcome = await runs.start({
    workflow: 'writing',
    document,
    problems: [],
    session: {},
    onlyStep,
  })
  if (!outcome.ok) throw new Error(outcome.error.message)
  expect(outcome.result.direct).toBe(true)
  expect(outcome.result.prompt).toBe('')
  return outcome.result.instance.id
}
async function finished(id: string) {
  await vi.waitFor(() => expect(executor.running(id)).toBe(false), { timeout: 12000, interval: 20 })
  return executor.trace(id)
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'wl-models-'))
  store = new ModelStore(join(root, 'private'))
  executor = new ModelExecutor(store, root)
  runs = new RunService({ dataDir: () => root, models: executor })
  calls.length = 0
  server = createServer(async (req, res) => {
    let data = ''
    for await (const piece of req) data += piece
    const body = JSON.parse(data)
    calls.push({ path: req.url, auth: req.headers.authorization, body })
    if (body.model === 'fail') {
      res.writeHead(401).end(req.headers.authorization)
      return
    }
    if (body.model === 'slow') return
    const attempt = calls.filter((c) => c.body.model === body.model).length
    const text =
      body.model === 'revision'
        ? `draft-${attempt}\nverdict=${attempt < 4 ? 'redo' : 'pass'}`
        : body.model === 'endless'
          ? 'verdict=redo'
          : body.model === 'echo'
            ? body.messages[0].content
            : body.model === 'branch'
              ? calls.filter((c) => c.body.model === 'branch').length === 1
                ? 'redo'
                : 'pass'
              : `reply ${calls.length}`
    res.end(
      JSON.stringify(
        req.url?.endsWith('/responses')
          ? {
              output: [{ type: 'message', content: [{ type: 'output_text', text }] }],
              usage: { input_tokens: 15, output_tokens: 3 },
            }
          : {
              choices: [{ message: { content: text } }],
              usage: { prompt_tokens: 6, completion_tokens: 2, total_tokens: 8 },
            },
      ),
    )
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const addr = server.address()
  if (!addr || typeof addr === 'string') throw new Error('test server')
  const base = `http://127.0.0.1:${addr.port}`
  const saved = await store.save({
    name: 'Alpha',
    provider: 'one',
    modelId: 'alpha',
    api: 'chat',
    baseUrl: `${base}/first/v1/`,
    key: firstKey,
  })
  chat = required(saved.profiles[0])
  responses = required(
    (
      await store.save({
        name: 'Beta',
        provider: 'two',
        modelId: 'beta',
        api: 'responses',
        baseUrl: `${base}/second/v1/responses`,
        key: secondKey,
      })
    ).profiles[1],
  )
})
afterEach(async () => {
  vi.unstubAllGlobals()
  executor.dispose()
  server.closeAllConnections()
  server.close()
  await rm(root, { recursive: true, force: true })
})

describe('step models', () => {
  it('reloads bindings and accounts, routes by graph edges and passes only the relevant answers', async () => {
    const doc = graph()
    doc.nodes.push({
      type: 'wfInput',
      id: 'topic',
      position: { x: 1, y: 1 },
      data: { question: 'Topic?', default: 'garden' },
    })
    doc.edges.push(edge('topic', 'z'))
    const saved = writeDocument(doc)
    expect(saved).not.toContain(firstKey)
    const reloaded = readDocument(saved).document
    expect(reloaded).not.toBeNull()
    const catalog = await new ModelStore(join(root, 'private')).list()
    expect(catalog.profiles).toEqual([chat, responses])
    expect(JSON.stringify(catalog)).not.toContain(firstKey)
    const id = await start(required(reloaded))
    const trace = await finished(id)
    expect(trace?.status).toBe('done')
    expect(calls.map((c) => [c.path, c.auth, c.body.model])).toEqual([
      ['/first/v1/chat/completions', `Bearer ${firstKey}`, 'alpha'],
      ['/second/v1/responses', `Bearer ${secondKey}`, 'beta'],
    ])
    const first = await executor.trace(id, 0)
    expect(calls[0]?.body.messages).toEqual([{ role: 'user', content: 'do z\n\nTopic?\ngarden' }])
    expect(calls[1]?.body.input).toContain(
      JSON.stringify({ from: 'z', round: 1, output: 'reply 1' }),
    )
    expect(trace?.call?.sources).toEqual([{ step: 'z', round: 1, index: 0 }])
    expect(first?.call?.usage).toEqual({ input: 6, output: 2, total: 8 })
    expect(trace?.call?.usage).toEqual({ input: 15, output: 3, total: 18 })
    expect(trace?.metrics).toMatchObject({
      total: 2,
      completed: 2,
      skipped: 0,
      accounts: [
        { accountId: chat.accountId, calls: 1, tokens: 8, reported: 1 },
        { accountId: responses.accountId, calls: 1, tokens: 18, reported: 1 },
      ],
    })
    expect(required(trace?.metrics?.endedAt)).toBeGreaterThanOrEqual(
      required(trace?.metrics?.startedAt),
    )
    expect(required(trace?.call?.endedAt)).toBeGreaterThanOrEqual(required(trace?.call?.startedAt))
    expect(first?.call?.output).toBe('reply 1')
    expect(trace?.call?.input).toBe(calls[1]?.body.input)
    expect(trace?.call?.output).toBe('reply 2')
    expect(await executor.trace(id, undefined, trace?.revision)).toBeNull()
    expect(await readFile(snapshotFile(root, id), 'utf8')).toContain(chat.id)
    expect(JSON.stringify([first, trace, await runs.view(id, undefined)])).not.toContain(firstKey)
    const resumed = await runs.resume(id, {})
    expect(resumed.ok && resumed.result.payloadPaths).toEqual({})
    expect(calls).toHaveLength(2)
  })
  it('serializes simultaneous account edits from two plugin windows', async () => {
    const other = new ModelStore(join(root, 'private'))
    await Promise.all([
      store.account(chat.accountId, 'rename', 'new chat'),
      other.account(responses.accountId, 'rename', 'new responses'),
    ])
    expect((await store.list()).accounts.map((a) => a.name)).toEqual(['new chat', 'new responses'])
  })
  it('edits without changing the reference or silently forwarding a saved key to another address', async () => {
    const edited = await store.save({ ...chat, name: 'renamed' })
    expect(edited.profiles[0]?.id).toBe(chat.id)
    expect((await store.credential(chat.accountId, chat.baseUrl)).token).toBe(firstKey)
    await expect(store.save({ ...chat, baseUrl: responses.baseUrl })).rejects.toThrow()
    await expect(store.account(chat.accountId, 'delete')).rejects.toThrow()
    const duplicate = required(
      (await store.save({ ...chat, id: undefined, name: 'sibling' })).profiles.at(-1),
    )
    await store.save({ ...duplicate, key: randomUUID() })
    expect((await store.credential(chat.accountId, chat.baseUrl)).token).toBe(firstKey)
    await store.remove(chat.id)
    await store.account(chat.accountId, 'delete')
    await expect(start(graph())).rejects.toThrow('步骤')
    expect(calls).toHaveLength(0)
  })
  it('blocks partial bindings before starting a full run, but can test one chosen step', async () => {
    const doc = graph()
    doc.nodes[1] = node('a')
    await expect(start(doc)).rejects.toThrow('a')
    expect(await runs.list(undefined, true)).toHaveLength(0)
    const single = await finished(await start(doc, 'z'))
    expect(single?.status).toBe('done')
    expect(single?.metrics).toMatchObject({ single: true, total: 1, completed: 1, skipped: 0 })
    expect(calls).toHaveLength(1)
  })
  it('honors no-handoff edges and joins only the selected branch after a loop', async () => {
    await store.save({ ...chat, modelId: 'branch' })
    const doc = graph()
    doc.nodes.push(node('start', responses.id), node('fix', responses.id))
    doc.edges = [
      edge('z', 'a', 'pass'),
      edge('z', 'fix', 'redo'),
      edge('fix', 'z'),
      edge('start', 'z'),
    ]
    required(doc.edges[0]).data = { when: 'pass', handoff: false }
    const trace = await finished(await start(doc))
    expect(trace?.steps).toEqual(['start', 'z', 'fix', 'z', 'a'])
    expect(trace?.metrics).toMatchObject({ total: 4, completed: 4, skipped: 0 })
    expect(trace?.call?.sources).toEqual([])
    expect(trace?.status).toBe('done')
    expect(calls.at(-1)?.body.input).toBe('do a')
  })
  it('delivers the last revision once, retracts a discarded exit and keeps route instructions out of the next prompt', async () => {
    await store.save({ ...chat, modelId: 'revision' })
    const doc = graph()
    doc.nodes.push(
      node('start', responses.id),
      node('repair', responses.id),
      node('archive', responses.id),
    )
    doc.edges = [
      edge('start', 'z'),
      edge('z', 'a', 'pass'),
      edge('z', 'archive', 'redo'),
      edge('z', 'repair', 'redo'),
      edge('repair', 'z'),
    ]
    const id = await start(doc)
    const trace = await finished(id)
    expect(trace?.status).toBe('done')
    expect(trace?.steps).toEqual(['start', 'z', 'repair', 'z', 'repair', 'z', 'repair', 'z', 'a'])
    expect(trace?.metrics).toMatchObject({ total: 5, completed: 4, skipped: 1 })
    expect(trace?.call?.sources).toEqual([{ step: 'z', round: 4, index: 7 }])
    expect(trace?.call?.input).toContain('"verdict":"pass","output":"draft-4"')
    expect(trace?.call?.input).not.toMatch(/draft-[123]|verdict=/u)
    expect((await executor.trace(id, 7))?.call?.output).toBe('draft-4\nverdict=pass')
    expect((await executor.trace(id, 7))?.call?.sources).toEqual([
      { step: 'repair', round: 3, index: 6 },
    ])
    expect(trace?.metrics?.accounts.find((a) => a.accountId === chat.accountId)).toMatchObject({
      calls: 4,
      tokens: 32,
    })
  })
  it('stops endless loops after 12 visits without invoking the exit or counting duplicate steps', async () => {
    await store.save({ ...chat, modelId: 'endless' })
    const doc = graph()
    doc.edges = [edge('z', 'z', 'redo'), edge('z', 'a', 'pass')]
    const trace = await finished(await start(doc))
    expect(trace?.status).toBe('failed')
    expect(trace?.error).toContain('12')
    expect(trace?.metrics).toMatchObject({ completed: 1, total: 2 })
    expect(calls).toHaveLength(12)
    expect(trace?.call?.round).toBe(12)
  })
  it('isolates two simultaneous agent instances, their session pointers, and their handoffs', async () => {
    await store.save({ ...chat, modelId: 'echo' })
    const peer = new ModelExecutor(new ModelStore(join(root, 'private')), root)
    const other = new RunService({ dataDir: () => root, models: peer })
    const run = async (service: RunService, id: string) => {
      const outcome = await service.start({
        workflow: 'writing',
        document: graph(),
        problems: [],
        session: { id },
        goal: id,
      })
      if (!outcome.ok) throw new Error(outcome.error.message)
      return outcome.result.instance.id
    }
    const [one, two] = await Promise.all([run(runs, 'agent-A'), run(other, 'agent-B')])
    expect(one).not.toBe(two)
    await vi.waitFor(() => expect(executor.running(one) || peer.running(two)).toBe(false))
    expect(await runs.currentOf('agent-A')).toBe(one)
    expect(await runs.currentOf('agent-B')).toBe(two)
    const first = await peer.trace(one)
    const second = await executor.trace(two)
    expect(first?.call?.input).toContain('agent-A')
    expect(first?.call?.input).not.toContain('agent-B')
    expect(second?.call?.input).toContain('agent-B')
    expect(second?.call?.input).not.toContain('agent-A')
    expect(first?.status).toBe('done')
    expect(second?.status).toBe('done')
    peer.dispose()
  })
  it('keeps upstream errors out of state and never dispatches a downstream step after a failure', async () => {
    await store.save({ ...chat, modelId: 'fail' })
    const trace = await finished(await start(graph()))
    expect(trace?.status).toBe('failed')
    expect(trace?.call?.error).toContain('401')
    expect(JSON.stringify(trace)).not.toContain(firstKey)
    expect(calls).toHaveLength(1)
  })
  it('exposes an in-flight call and stops it without falling back', async () => {
    await store.save({ ...chat, modelId: 'slow' })
    const id = await start(graph())
    await vi.waitFor(() => expect(calls).toHaveLength(1), { timeout: 10000 })
    expect((await executor.trace(id))?.call).toMatchObject({
      step: 'z',
      modelId: 'slow',
      input: 'do z',
    })
    expect((await runs.remove(id, true)).ok).toBe(false)
    const other = new RunService({ dataDir: () => root, models: new ModelExecutor(store, root) })
    expect((await other.remove(id, true)).ok).toBe(false)
    expect((await other.state(id, {}, { status: 'done' })).ok).toBe(false)
    expect((await other.save(id, undefined, [], undefined)).ok).toBe(false)
    expect(executor.stop(id)).toBe(true)
    expect((await finished(id))?.status).toBe('cancelled')
    expect(calls).toHaveLength(1)
  })
  it('starts a bound graph from the execution tool once and never returns a host dispatch plan', async () => {
    const result = await runs.compile({
      document: graph(),
      workflow: 'write',
      session: {},
      problems: [],
      goal: 'Report',
    })
    if (!result.ok || !('instance' in result.result)) throw new Error('Missing execution')
    expect(result.result.plan).toContain('模型控制台')
    expect(result.result.payloadPaths).toEqual({})
    const id = result.result.instance
    expect((await finished(id))?.status).toBe('done')
    expect((await executor.trace(id, 0))?.call?.input).toContain('Report')
    await runs.resume(id, {})
    expect(calls).toHaveLength(2)
  })
  it('uses only reported token counts and accepts explicit zero usage', () => {
    expect(modelUsage(undefined)).toBeUndefined()
    expect(modelUsage({ input_tokens: 12, output_tokens: -3 })).toBeUndefined()
    expect(modelUsage({ total_tokens: 0 })).toMatchObject({ total: 0 })
  })
  it('checks balances only for the selected official DeepSeek key and returns numeric balances only', async () => {
    const key = randomUUID()
    const saved = await store.save({
      ...chat,
      id: undefined,
      baseUrl: 'https://api.deepseek.com/v1',
      key,
    })
    const account = required(saved.profiles.at(-1)).accountId
    const fetcher = vi.fn(async () =>
      Response.json({
        is_available: true,
        balance_infos: [
          { currency: 'CNY', total_balance: '1.23', extra: key },
          { currency: 'USD', total_balance: key },
        ],
      }),
    )
    vi.stubGlobal('fetch', fetcher)
    await expect(store.balance(chat.accountId)).rejects.toThrow()
    expect(fetcher).not.toHaveBeenCalled()
    const result = await store.balance(account)
    expect(result.balances).toEqual([{ currency: 'CNY', amount: '1.23' }])
    expect(fetcher).toHaveBeenCalledWith(
      'https://api.deepseek.com/user/balance',
      expect.objectContaining({ redirect: 'error', headers: { Authorization: `Bearer ${key}` } }),
    )
    expect(JSON.stringify(result)).not.toContain(key)
  })
  it('rejects URLs with credentials or remote plain HTTP', () => {
    for (const url of [
      'https://name:secret@example.com/v1',
      'https://example.com/v1?key=x',
      'http://example.com',
      'file:///tmp',
    ])
      expect(() => normalizeBase(url)).toThrow()
  })
})

describe('ChatGPT sign-in', () => {
  it('requires the matching callback, verifies the identity and uses a separate, revocable Responses account', async () => {
    const { url, attempt } = await store.authorize()
    const params = new URL(url).searchParams
    const redirect = required(params.get('redirect_uri'))
    expect(params.get('client_id')).toBe('dynamic_agent_client')
    const send = globalThis.fetch
    expect((await send(`${redirect}?state=wrong`)).status).toBe(400)
    expect(store.login.status(attempt).status).toBe('pending')
    const { publicKey, privateKey } = await generateKeyPair('RS256')
    const issuer = 'https://auth.openai.com'
    const client = 'test-assigned-client'
    const idToken = await new SignJWT({ nonce: params.get('nonce'), email: 'sample@example.org' })
      .setProtectedHeader({ alg: 'RS256', kid: '1' })
      .setSubject('local-user')
      .setAudience(client)
      .setIssuer(issuer)
      .setExpirationTime('5m')
      .sign(privateKey)
    const access = randomUUID(),
      refresh = randomUUID()
    const revoked = vi.fn()
    vi.stubGlobal('fetch', async (input: URL | string, init: RequestInit) => {
      const path = new URL(input).pathname
      if (path === '/.well-known/openid-configuration')
        return Response.json({
          issuer,
          jwks_uri: `${issuer}/jwks`,
          revocation_endpoint: `${issuer}/revoke`,
        })
      if (path === '/jwks')
        return Response.json({
          keys: [{ ...(await exportJWK(publicKey)), kid: '1', alg: 'RS256' }],
        })
      if (path === '/revoke') {
        revoked()
        return new Response('')
      }
      if (path === '/api/accounts/oauth/token')
        return Response.json({
          access_token: access,
          refresh_token: refresh,
          expires_in: 3600,
          id_token: idToken,
          scope: 'chatgpt.tokens.use.direct resource.invoke',
        })
      if (path === '/v1/responses') {
        expect(init.redirect).toBe('error')
        expect(JSON.parse(String(init.body))).toMatchObject({ store: false, stream: true })
        return new Response(
          'data: {"type":"response.output_text.delta","delta":"Hi"}\n\ndata: {"type":"response.completed","response":{"status":"completed","usage":{"input_tokens":11,"output_tokens":5}}}\n\n',
        )
      }
      throw new Error('unexpected path')
    })
    const response = await send(
      `${redirect}?${new URLSearchParams({ state: required(params.get('state')), client_id: client, code: 'local-grant' })}`,
    )
    expect(response.ok).toBe(true)
    const status = store.login.status(attempt)
    if (status.status !== 'done') throw new Error('sign-in failed')
    const { accountId } = status
    const catalog = await store.list()
    expect(JSON.stringify(catalog)).not.toContain(access)
    const profile = { ...responses, baseUrl: OPENAI_BASE, accountId, id: undefined }
    await expect(store.save({ ...profile, baseUrl: chat.baseUrl })).rejects.toThrow()
    await expect(store.save({ ...profile, api: 'chat' })).rejects.toThrow()
    const saved = await store.save(profile)
    const auth = await store.credential(accountId, OPENAI_BASE)
    expect(
      await infer(required(saved.profiles.at(-1)), 'test', auth, new AbortController().signal),
    ).toEqual({ output: 'Hi', usage: { input: 11, output: 5, total: 16 } })
    const logout = await store.account(accountId, 'logout')
    expect(logout.accounts.at(-1)?.connected).toBe(false)
    expect(revoked).toHaveBeenCalledOnce()
    const again = await store.authorize(accountId)
    expect(new URL(again.url).searchParams.get('client_id')).toBe(client)
    store.login.status(again.attempt, true)
    expect(store.login.status(again.attempt).status).toBe('cancelled')
  })
})

describe('multi-model compatibility (v1.3.0)', () => {
  it('supports Anthropic Messages API, Gemini Native API, local keyless HTTP, array content, uppercase finish_reason, and forced SSE', async () => {
    const anthropicKey = randomUUID()
    const geminiKey = randomUUID()
    const seen: { url: string; headers: Headers; body: Record<string, unknown> }[] = []

    vi.stubGlobal('fetch', async (input: URL | string, init?: RequestInit) => {
      const url = String(input)
      const headers = new Headers(init?.headers)
      const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {}
      seen.push({ url, headers, body })

      if (url.endsWith('/messages')) {
        return Response.json({
          content: [{ type: 'text', text: 'claude reply' }],
          usage: { input_tokens: 10, output_tokens: 4 },
        })
      }
      if (url.includes(':generateContent')) {
        return Response.json({
          candidates: [
            {
              content: {
                parts: [
                  { text: 'hidden thinking', thought: true },
                  { text: 'gemini ' },
                  { text: 'reply' },
                ],
              },
            },
          ],
          usageMetadata: { promptTokenCount: 7, candidatesTokenCount: 3, totalTokenCount: 10 },
        })
      }
      if (body.model === 'sse-chat') {
        return new Response(
          'data: {"choices":[{"delta":{"content":"hello "}}]}\n\ndata: {"choices":[{"delta":{"content":"sse"},"finish_reason":"STOP"}],"usage":{"prompt_tokens":2,"completion_tokens":3,"total_tokens":5}}',
          { headers: { 'Content-Type': 'text/event-stream; charset=utf-8' } },
        )
      }
      return Response.json({
        choices: [
          {
            finish_reason: 'STOP',
            message: { content: [{ type: 'text', text: 'local array reply' }] },
          },
        ],
        usage: { prompt_tokens: 4, completion_tokens: 5, total_tokens: 9 },
      })
    })

    const savedAnthropic = await store.save({
      name: 'Claude',
      provider: 'Anthropic',
      modelId: 'claude-sonnet-4-6',
      api: 'anthropic',
      baseUrl: 'https://api.anthropic.com/v1/messages',
      key: anthropicKey,
    })
    const claudeProfile = required(savedAnthropic.profiles.at(-1))
    expect(claudeProfile.baseUrl).toBe('https://api.anthropic.com/v1')
    const claudeRes = await infer(
      claudeProfile,
      'hi',
      await store.credential(claudeProfile.accountId, claudeProfile.baseUrl),
      new AbortController().signal,
    )
    expect(claudeRes).toEqual({
      output: 'claude reply',
      usage: { input: 10, output: 4, total: 14 },
    })
    expect(seen.at(-1)?.headers.get('x-api-key')).toBe(anthropicKey)
    expect(seen.at(-1)?.headers.get('anthropic-version')).toBe('2023-06-01')

    const savedGemini = await store.save({
      name: 'Gemini',
      provider: 'Gemini',
      modelId: 'gemini-2.5-pro',
      api: 'gemini',
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
      key: geminiKey,
    })
    const geminiProfile = required(savedGemini.profiles.at(-1))
    const geminiRes = await infer(
      geminiProfile,
      'hi',
      await store.credential(geminiProfile.accountId, geminiProfile.baseUrl),
      new AbortController().signal,
    )
    expect(geminiRes).toEqual({ output: 'gemini reply', usage: { input: 7, output: 3, total: 10 } })
    expect(seen.at(-1)?.headers.get('x-goog-api-key')).toBe(geminiKey)

    // Local / LAN Ollama without API key
    const savedLocal = await store.save({
      name: 'Ollama LAN',
      provider: 'Ollama',
      modelId: 'qwen3',
      api: 'chat',
      baseUrl: 'http://192.168.1.20:11434/v1',
    })
    const localProfile = required(savedLocal.profiles.at(-1))
    const localAuth = await store.credential(localProfile.accountId, localProfile.baseUrl)
    expect(localAuth).toEqual({ token: '', oauth: false })
    const localRes = await infer(localProfile, 'hi', localAuth, new AbortController().signal)
    expect(localRes).toEqual({
      output: 'local array reply',
      usage: { input: 4, output: 5, total: 9 },
    })
    expect(seen.at(-1)?.headers.get('authorization')).toBeNull()

    // Forced SSE on non-OAuth chat endpoint (with no trailing newline)
    const sseRes = await infer(
      { ...localProfile, modelId: 'sse-chat' },
      'hi',
      localAuth,
      new AbortController().signal,
    )
    expect(sseRes).toEqual({ output: 'hello sse', usage: { input: 2, output: 3, total: 5 } })
  })

  it('parses markdown-formatted branch verdicts cleanly', async () => {
    await store.save({ ...chat, modelId: 'md-verdict' })
    const doc = graph()
    doc.edges = [edge('z', 'a', 'pass')]
    const originalFetch = globalThis.fetch
    vi.stubGlobal('fetch', async (input: URL | string, init?: RequestInit) => {
      const url = String(input)
      if (url.endsWith('/chat/completions')) {
        return Response.json({
          choices: [
            {
              finish_reason: 'stop',
              message: { content: 'Analysis done.\n```text\n**verdict=「pass」**\n```' },
            },
          ],
        })
      }
      return originalFetch(input, init)
    })
    const trace = await finished(await start(doc))
    expect(trace?.status).toBe('done')
    expect(trace?.steps).toEqual(['z', 'a'])
  })
})
