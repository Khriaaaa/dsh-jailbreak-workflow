import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import { createRemoteJWKSet, jwtVerify } from 'jose'
import type { LoginStatus } from '../../shared/models.ts'
import { OPENAI_BASE } from '../../shared/models.ts'

const issuer = 'https://auth.openai.com'
const dynamic = 'dynamic_agent_client'
const planScope = 'chatgpt.tokens.use.direct'
const random = () => randomBytes(32).toString('base64url')
const authError = () => new Error('ChatGPT 授权失败，请重新登录并允许使用套餐。')

export interface SessionTokens {
  access: string
  refresh?: string
  expires: number
  scopes: string[]
}
export interface Registration {
  client: string
  subject: string
  email: string
  tokens?: SessionTokens
}

async function discovery(field: 'jwks_uri' | 'revocation_endpoint') {
  const response = await fetch(`${issuer}/.well-known/openid-configuration`, {
    redirect: 'error',
    signal: AbortSignal.timeout(10000),
  })
  if (!response.ok) throw authError()
  const metadata = await response.json()
  const url = new URL(metadata[field])
  if (metadata.issuer !== issuer || url.origin !== issuer) throw authError()
  return url
}

async function grant(client: string, params: Record<string, string>, old?: SessionTokens) {
  const response = await fetch(`${issuer}/api/accounts/oauth/token`, {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(20000),
    body: new URLSearchParams({ client_id: client, resource: OPENAI_BASE, ...params }),
  })
  if (!response.ok) throw authError()
  const data = await response.json().catch(() => {
    throw authError()
  })
  if (
    typeof data?.access_token !== 'string' ||
    !data.access_token ||
    !Number.isFinite(data.expires_in) ||
    data.expires_in <= 0
  )
    throw authError()
  const tokens: SessionTokens = {
    access: data.access_token,
    refresh: data.refresh_token ?? old?.refresh,
    expires: Date.now() + data.expires_in * 1000,
    scopes: typeof data.scope === 'string' ? data.scope.split(' ') : (old?.scopes ?? []),
  }
  return { tokens, idToken: data.id_token }
}
export const planEnabled = (reg: Registration) => reg.tokens?.scopes.includes(planScope) === true

export async function renew(reg: Registration) {
  if (!planEnabled(reg) || !reg.tokens) throw authError()
  if (reg.tokens.expires > Date.now() + 60000) return
  if (!reg.tokens.refresh) throw authError()
  reg.tokens = (
    await grant(
      reg.client,
      { grant_type: 'refresh_token', refresh_token: reg.tokens.refresh },
      reg.tokens,
    )
  ).tokens
}

export async function revoke(reg: Registration) {
  const token = reg.tokens?.refresh
  if (!token) return true
  for (const delay of [0, 500]) {
    if (delay) await new Promise((resolve) => setTimeout(resolve, delay))
    try {
      const response = await fetch(await discovery('revocation_endpoint'), {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(8000),
        body: new URLSearchParams({
          token,
          token_type_hint: 'refresh_token',
          client_id: reg.client,
        }),
      })
      if (response.ok) return true
      if (response.status < 500) break
    } catch {
      /* 无法在线撤销时仍清除本机凭据。 */
    }
  }
  return false
}

/** 只接受本次浏览器授权的回调。验证通过以前不改账号，不向画布返回任何令牌。 */
export class ChatGPTLogin {
  private attempts = new Map<string, { status: LoginStatus; close: () => void }>()

  status(attempt: string, cancel = false): LoginStatus {
    const pending = this.attempts.get(attempt)
    if (!pending) return { status: 'cancelled' }
    if (cancel && pending.status.status === 'pending') pending.close()
    return pending.status
  }
  dispose() {
    for (const entry of this.attempts.values()) entry.close()
    this.attempts.clear()
  }
  async begin(
    host: string,
    previous: Registration | undefined,
    save: (reg: Registration) => Promise<string>,
  ) {
    if (this.attempts.size >= 32) throw new Error('登录请求过多，请稍后重试。')
    const attempt = randomUUID()
    const state = random(),
      nonce = random(),
      verifier = random()
    let redirect = ''
    let processing = false
    const entry: { status: LoginStatus; close: () => void } = {
      status: { status: 'pending' },
      close: () => {
        if (entry.status.status === 'pending') entry.status = { status: 'cancelled' }
        if (server.listening) server.close()
      },
    }
    const server = createServer(async (req, res) => {
      res.setHeader('Cache-Control', 'no-store')
      res.setHeader('Content-Type', 'text/plain; charset=utf-8')
      res.setHeader('Referrer-Policy', 'no-referrer')
      const url = new URL(`http://127.0.0.1${req.url?.startsWith('/') ? req.url : '/'}`)
      const values = url.searchParams
      if (
        url.pathname !== '/auth/callback' ||
        values.get('state') !== state ||
        processing ||
        entry.status.status !== 'pending'
      ) {
        res.writeHead(400).end('Invalid callback')
        return
      }
      processing = true
      try {
        const code = values.get('code')
        const client = values.get('client_id') ?? previous?.client
        if (
          values.has('error') ||
          !code ||
          !client ||
          client === dynamic ||
          (previous && client !== previous.client)
        )
          throw authError()
        const { tokens, idToken } = await grant(client, {
          grant_type: 'authorization_code',
          code,
          code_verifier: verifier,
          redirect_uri: redirect,
        })
        const { payload } = await jwtVerify(
          idToken,
          createRemoteJWKSet(await discovery('jwks_uri')),
          {
            issuer,
            audience: client,
            algorithms: ['RS256'],
            requiredClaims: ['sub', 'exp', 'nonce'],
          },
        )
        if (
          !payload.sub ||
          payload.nonce !== nonce ||
          (previous && payload.sub !== previous.subject) ||
          entry.status.status !== 'pending'
        )
          throw authError()
        const accountId = await save({
          client,
          subject: payload.sub,
          email: typeof payload.email === 'string' ? payload.email : 'ChatGPT',
          tokens,
        })
        entry.status = { status: 'done', accountId }
        res.end('已登录 ChatGPT。可以关闭此页，返回工作流。')
      } catch {
        entry.status = { status: 'failed' }
        res.writeHead(400).end('未完成授权。请返回工作流重试。')
      } finally {
        entry.close()
      }
    })
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject)
      server.listen(0, '127.0.0.1', () => resolve())
    })
    server.unref()
    const addr = server.address()
    if (!addr || typeof addr === 'string') throw authError()
    redirect = `http://127.0.0.1:${addr.port}/auth/callback`
    const params = new URLSearchParams({
      client_id: previous?.client ?? dynamic,
      ...(previous ? {} : { agent_name_hint: 'DSH Jailbreak Workflow' }),
      ext_agent_host_id: host,
      response_type: 'code',
      redirect_uri: redirect,
      resource: OPENAI_BASE,
      scope: `openid profile email offline_access resource.invoke ${planScope}`,
      state,
      nonce,
      code_challenge_method: 'S256',
      code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    })
    this.attempts.set(attempt, entry)
    setTimeout(() => {
      entry.close()
      this.attempts.delete(attempt)
    }, 300000).unref()
    return { attempt, url: `${issuer}/api/accounts/authorize?${params}` }
  }
}
