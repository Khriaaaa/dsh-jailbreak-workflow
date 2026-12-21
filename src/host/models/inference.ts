import type { ModelProfile, ModelUsage } from '../../shared/models.ts'

const limit = 8 * 1024 * 1024
const sizeLimitError = () => new Error('模型响应超过 8 MiB。')
const badResponse = () => new Error('模型未返回完整的文本结果。')

function tokenCount(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined
}

export function modelUsage(raw: unknown): ModelUsage | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const data = raw as Record<string, unknown>
  const input =
    tokenCount(data.input_tokens) ??
    tokenCount(data.prompt_tokens) ??
    tokenCount(data.promptTokenCount)
  const output =
    tokenCount(data.output_tokens) ??
    tokenCount(data.completion_tokens) ??
    tokenCount(data.candidatesTokenCount)
  const total =
    tokenCount(data.total_tokens) ??
    tokenCount(data.totalTokenCount) ??
    (input !== undefined && output !== undefined ? tokenCount(input + output) : undefined)
  if (total === undefined) return undefined
  return { input, output, total }
}

function extractTextParts(value: unknown): string {
  if (typeof value === 'string') return value
  if (!Array.isArray(value)) return ''
  return value
    .map((part) => {
      if (typeof part === 'string') return part
      if (!part || typeof part !== 'object') return ''
      const item = part as Record<string, unknown>
      if (item.thought === true) return ''
      if (typeof item.text === 'string') return item.text
      if (typeof item.content === 'string') return item.content
      return ''
    })
    .filter(Boolean)
    .join('\n')
}

function responseText(data: Record<string, unknown>) {
  if (data.error) throw badResponse()
  if (data.status && data.status !== 'completed') throw badResponse()
  if (typeof data.output_text === 'string') return data.output_text
  if (!Array.isArray(data.output)) return ''
  return data.output
    .flatMap((item) => (Array.isArray(item?.content) ? item.content : []))
    .filter(
      (part) =>
        (part?.type === 'output_text' || part?.type === 'text') && typeof part.text === 'string',
    )
    .map((part) => part.text)
    .join('\n')
}

function parseJsonPayload(data: Record<string, unknown>): {
  output: string
  usage?: ModelUsage
} {
  if (data.error) throw badResponse()

  // OpenAI Chat Completions (and compatible gateways)
  const choice = Array.isArray(data.choices)
    ? (data.choices[0] as Record<string, unknown> | undefined)
    : undefined
  if (choice) {
    const reason =
      typeof choice.finish_reason === 'string' ? choice.finish_reason.toLowerCase() : ''
    const allowedReasons = new Set(['', 'stop', 'end_turn', 'eos', 'length'])
    if (reason && !allowedReasons.has(reason)) throw badResponse()
    const message = choice.message as Record<string, unknown> | undefined
    const output = extractTextParts(message?.content)
    return { output, usage: modelUsage(data.usage) }
  }

  // Anthropic Messages API
  if (Array.isArray(data.content)) {
    const output = data.content
      .filter(
        (part): part is Record<string, unknown> =>
          !!part && typeof part === 'object' && (part as Record<string, unknown>).type === 'text',
      )
      .map((part) => (typeof part.text === 'string' ? part.text : ''))
      .filter(Boolean)
      .join('\n')
    return { output, usage: modelUsage(data.usage) }
  }

  // Google Gemini Native API
  if (Array.isArray(data.candidates)) {
    const candidate = data.candidates[0] as Record<string, unknown> | undefined
    const content = candidate?.content as Record<string, unknown> | undefined
    const parts = Array.isArray(content?.parts) ? content.parts : []
    const output = parts
      .filter(
        (part): part is Record<string, unknown> =>
          !!part &&
          typeof part === 'object' &&
          (part as Record<string, unknown>).thought !== true &&
          typeof (part as Record<string, unknown>).text === 'string',
      )
      .map((part) => String(part.text))
      .join('')
    return { output, usage: modelUsage(data.usageMetadata) }
  }

  // OpenAI Responses API
  return { output: responseText(data), usage: modelUsage(data.usage) }
}

async function readBody(response: Response, stream: boolean) {
  if (!response.body) throw badResponse()
  const decoder = new TextDecoder()
  let text = '',
    deltas = '',
    size = 0
  let usage: ModelUsage | undefined
  let anthropicInput: number | undefined
  let sawEvent = false

  const handleSseLine = (line: string): { output: string; usage?: ModelUsage } | undefined => {
    if (!line.startsWith('data:')) return undefined
    const value = line.slice(5).trim()
    if (!value || value === '[DONE]') return undefined
    const event = JSON.parse(value) as Record<string, unknown>
    sawEvent = true

    // OpenAI Responses SSE
    if (event.type === 'response.output_text.delta' && typeof event.delta === 'string') {
      deltas += event.delta
      return undefined
    }
    if (event.type === 'response.completed' || event.type === 'response.done') {
      const resp =
        event.response && typeof event.response === 'object'
          ? (event.response as Record<string, unknown>)
          : undefined
      return {
        output: (resp ? responseText(resp) : '') || deltas,
        usage: modelUsage(resp?.usage) ?? usage,
      }
    }
    if (
      event.type === 'error' ||
      event.type === 'response.failed' ||
      event.type === 'response.incomplete'
    ) {
      throw badResponse()
    }

    // Anthropic Messages SSE
    if (event.type === 'message_start') {
      const msg = event.message as Record<string, unknown> | undefined
      const msgUsage = modelUsage(msg?.usage)
      if (msgUsage?.input !== undefined) anthropicInput = msgUsage.input
      if (msgUsage) usage = msgUsage
      return undefined
    }
    if (event.type === 'content_block_delta') {
      const delta = event.delta as Record<string, unknown> | undefined
      if (delta?.type === 'text_delta' && typeof delta.text === 'string') deltas += delta.text
      return undefined
    }
    if (event.type === 'message_delta') {
      const rawUsage = event.usage as Record<string, unknown> | undefined
      if (rawUsage) {
        usage = modelUsage({
          ...(anthropicInput !== undefined ? { input_tokens: anthropicInput } : {}),
          ...rawUsage,
        })
      }
      return undefined
    }
    if (event.type === 'message_stop') {
      return { output: deltas, usage }
    }

    // OpenAI Chat Completions SSE
    if (event.usage) {
      const parsedUsage = modelUsage(event.usage)
      if (parsedUsage) usage = parsedUsage
    }
    if (Array.isArray(event.choices)) {
      const choice = event.choices[0] as Record<string, unknown> | undefined
      const delta = choice?.delta as Record<string, unknown> | undefined
      if (delta?.content !== undefined) deltas += extractTextParts(delta.content)
      const reason =
        typeof choice?.finish_reason === 'string' ? choice.finish_reason.toLowerCase() : ''
      if (reason && !['stop', 'end_turn', 'eos', 'length'].includes(reason)) throw badResponse()
    }
    return undefined
  }

  for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
    size += chunk.byteLength
    if (size > limit) throw sizeLimitError()
    text += decoder.decode(chunk, { stream: true })
    if (!stream) continue
    const lines = text.split(/\r?\n/u)
    text = lines.pop() ?? ''
    for (const line of lines) {
      const done = handleSseLine(line)
      if (done) return done
    }
  }
  text += decoder.decode()
  if (stream) {
    for (const line of text.split(/\r?\n/u)) {
      const done = handleSseLine(line)
      if (done) return done
    }
    if (sawEvent && deltas.trim()) return { output: deltas, usage }
    throw badResponse()
  }
  const data = JSON.parse(text) as Record<string, unknown>
  return parseJsonPayload(data)
}

/** 只接受文本结果。上游错误正文、请求头和异常对象均不回传，不自动重放。 */
export async function infer(
  profile: ModelProfile,
  input: string,
  auth: { token: string; oauth: boolean },
  signal: AbortSignal,
): Promise<{ output: string; usage?: ModelUsage }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  let url: string
  let body: Record<string, unknown>

  if (profile.api === 'anthropic') {
    url = `${profile.baseUrl}/messages`
    headers['anthropic-version'] = '2023-06-01'
    if (auth.token) headers['x-api-key'] = auth.token
    body = {
      model: profile.modelId,
      max_tokens: 8192,
      messages: [{ role: 'user', content: input }],
    }
  } else if (profile.api === 'gemini') {
    url = `${profile.baseUrl}/models/${encodeURIComponent(profile.modelId)}:generateContent`
    if (auth.token) headers['x-goog-api-key'] = auth.token
    body = {
      contents: [{ role: 'user', parts: [{ text: input }] }],
    }
  } else if (profile.api === 'chat') {
    url = `${profile.baseUrl}/chat/completions`
    if (auth.token) headers.Authorization = `Bearer ${auth.token}`
    body = { model: profile.modelId, messages: [{ role: 'user', content: input }], stream: false }
  } else {
    url = `${profile.baseUrl}/responses`
    if (auth.token) headers.Authorization = `Bearer ${auth.token}`
    body = { model: profile.modelId, input, store: false, stream: auth.oauth }
  }

  const timeout = AbortSignal.timeout(180000)
  const response = await fetch(url, {
    method: 'POST',
    redirect: 'error',
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.any([signal, timeout]),
  }).catch(() => {
    if (signal.aborted) throw new Error('已停止执行。')
    throw new Error(timeout.aborted ? '模型请求超时。' : '模型连接失败，请检查地址和网络。')
  })
  if (!response.ok) {
    await response.body?.cancel().catch(() => {})
    throw new Error(`模型请求失败 (HTTP ${response.status})`)
  }
  const contentType = response.headers.get('content-type')?.toLowerCase() ?? ''
  const isSse = auth.oauth || contentType.includes('text/event-stream')
  const { output, usage } = await readBody(response, isSse).catch((err: unknown) => {
    if (signal.aborted) throw new Error('已停止执行。')
    if (timeout.aborted) throw new Error('模型请求超时。')
    if (err instanceof Error && err.message === '模型响应超过 8 MiB。') throw err
    throw badResponse()
  })
  if (typeof output !== 'string' || !output.trim()) throw badResponse()
  const safeOutput = auth.token ? output.replaceAll(auth.token, '[已隐藏]') : output
  return { output: safeOutput, usage }
}
