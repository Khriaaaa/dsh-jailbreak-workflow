import { createHash, randomUUID } from 'node:crypto'
import { mkdir } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import {
  type AccountBalance,
  ANTHROPIC_BASE,
  GEMINI_BASE,
  isLocalBaseUrl,
  type ModelAccount,
  type ModelApi,
  type ModelCatalog,
  type ModelProfile,
  OPENAI_BASE,
  type SaveModel,
  supportsBalance,
} from '../../shared/models.ts'
import { readFileText, writeFileAtomic } from '../store/atomic.ts'
import { acquireLock } from '../store/ownership.ts'
import { ChatGPTLogin, planEnabled, type Registration, renew, revoke } from './chatgpt.ts'

interface AccountRecord {
  id: string
  name: string
  baseUrl: string
  key?: string
  registration?: Registration
}
interface Vault {
  host: string
  profiles: ModelProfile[]
  accounts: AccountRecord[]
}

export function modelHome(dataDir: string) {
  const scope = createHash('sha256').update(resolve(dataDir)).digest('hex').slice(0, 20)
  return join(homedir(), '.config', 'dsh-jailbreak-workflow', scope)
}

function summary(vault: Vault): ModelCatalog {
  const accounts = vault.accounts.map(({ id, name, baseUrl, key, registration }): ModelAccount => {
    const localKeyless = !registration && isLocalBaseUrl(baseUrl)
    return {
      id,
      name,
      baseUrl,
      kind: registration ? 'chatgpt' : 'key',
      connected: !!(registration?.tokens || key || localKeyless),
      enabled: registration ? planEnabled(registration) : !!(key || localKeyless),
    }
  })
  return { profiles: vault.profiles, accounts }
}

function field(value: string | undefined) {
  if (!value?.trim() || value.length > 240 || /[\r\n]/u.test(value))
    throw new Error('请填写名称、提供方和模型 ID。')
  return value.trim()
}
export function normalizeBase(value: string) {
  let url: URL
  try {
    url = new URL(value.trim())
  } catch {
    throw new Error('Base URL 无效。')
  }
  const local = isLocalBaseUrl(url.href)
  if (
    (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.href.includes('?') ||
    url.href.includes('#')
  ) {
    throw new Error('请使用不含密钥和查询参数的 HTTPS 地址。本机或局域网服务也可用 HTTP。')
  }
  return url.href.replace(/\/+$/u, '').replace(/\/(chat\/completions|responses|messages)$/u, '')
}

export class ModelStore {
  readonly login = new ChatGPTLogin()
  private readonly home: string
  constructor(home: string) {
    this.home = home
  }
  private async read(): Promise<Vault> {
    const text = await readFileText(join(this.home, 'accounts.json'))
    if (text === null) return { host: `urn:uuid:${randomUUID()}`, accounts: [], profiles: [] }
    try {
      return JSON.parse(text)
    } catch {
      throw new Error('模型配置文件无法读取。')
    }
  }
  // 账号和模型同一事务提交。多窗口/多个插件进程共用时，刷新令牌也只能有一个写入者。
  private async change<T>(fn: (vault: Vault) => T | Promise<T>): Promise<T> {
    await mkdir(this.home, { recursive: true, mode: 0o700 })
    const release = await acquireLock(this.home, 'accounts')
    try {
      const data = await this.read()
      const result = await fn(data)
      await writeFileAtomic(join(this.home, 'accounts.json'), JSON.stringify(data), 0o600)
      return result
    } finally {
      await release()
    }
  }
  async list() {
    return summary(await this.read())
  }

  save(input: SaveModel) {
    return this.change((v) => {
      const old = v.profiles.find((p) => p.id === input.id)
      if (input.id && !old) throw new Error('模型已删除，请重新添加。')
      const baseUrl = normalizeBase(input.baseUrl)
      const validApis: readonly ModelApi[] = ['chat', 'responses', 'anthropic', 'gemini']
      if (!validApis.includes(input.api)) throw new Error('接口无效。')
      const name = field(input.name)
      const key = input.key?.trim()
      const local = isLocalBaseUrl(baseUrl)
      let account = v.accounts.find((a) => a.id === input.accountId)
      if (key) {
        if (/\s/u.test(key) || key.length > 8192) throw new Error('密钥格式无效。')
        if (
          [name, input.modelId, input.provider, baseUrl, input.accountName].some((value) =>
            value?.includes(key),
          )
        )
          throw new Error('请仅在密钥栏填写密钥。')
        // 修改一条模型的凭据不轮换其他模型正在使用的账号。
        if (
          !account ||
          account.registration ||
          account.id !== old?.accountId ||
          v.profiles.some((p) => p.accountId === account?.id && p !== old)
        ) {
          account = { id: randomUUID(), name: field(input.accountName || name), baseUrl, key }
          v.accounts.push(account)
        } else {
          account.key = key
          account.baseUrl = baseUrl
          if (input.accountName) account.name = field(input.accountName)
        }
      } else if (local && !input.accountId) {
        // 本机 / 局域网模型（Ollama / LM Studio / vLLM）在未绑定已有账号时允许免密钥创建或复用无密钥本地账号。
        account = v.accounts.find((a) => !a.registration && a.baseUrl === baseUrl && !a.key)
        if (!account) {
          account = { id: randomUUID(), name: field(input.accountName || name), baseUrl }
          v.accounts.push(account)
        }
      }
      if (
        !account ||
        account.baseUrl !== baseUrl ||
        (!account.registration && !account.key && !local)
      )
        throw new Error('请为此地址填写密钥或选择匹配的账号。')
      if (account.registration && (baseUrl !== OPENAI_BASE || input.api !== 'responses'))
        throw new Error('ChatGPT 账号仅支持官方 Responses 接口。')
      const profile: ModelProfile = {
        id: old?.id ?? randomUUID(),
        name,
        provider: account.registration ? 'ChatGPT' : field(input.provider),
        modelId: field(input.modelId),
        api: input.api,
        baseUrl,
        accountId: account.id,
      }
      if (old) v.profiles[v.profiles.indexOf(old)] = profile
      else v.profiles.push(profile)
      return summary(v)
    })
  }
  remove(id: string) {
    return this.change((v) => {
      v.profiles = v.profiles.filter((p) => p.id !== id)
      return summary(v)
    })
  }
  account(id: string, action: string, name?: string) {
    return this.change(async (v) => {
      const a = v.accounts.find((item) => item.id === id)
      if (!a) throw new Error('账号不存在。')
      if (action === 'rename') a.name = field(name)
      else if (action === 'logout' || action === 'delete') {
        if (action === 'delete' && v.profiles.some((p) => p.accountId === id))
          throw new Error('请先切换或删除使用此账号的模型。')
        const confirmed = !a.registration || (await revoke(a.registration))
        if (a.registration) delete a.registration.tokens
        delete a.key
        if (action === 'delete') v.accounts = v.accounts.filter((item) => item !== a)
        return { ...summary(v), revocationFailed: !confirmed }
      } else throw new Error('账号操作无效。')
      return summary(v)
    })
  }
  async authorize(id?: string) {
    const { host, previous } = await this.change((v) => {
      const previous = v.accounts.find((a) => a.id === id)?.registration
      if (id && !previous) throw new Error('找不到 ChatGPT 账号。')
      return { host: v.host, previous }
    })
    return this.login.begin(host, previous, (reg) =>
      this.change((v) => {
        const existing = v.accounts.find((a) => a.id === id)
        if (id && (!existing || existing.registration?.client !== reg.client))
          throw new Error('账号已变更。')
        if (!existing && v.accounts.some((a) => a.registration?.client === reg.client))
          throw new Error('账号已添加。')
        const account = existing ?? {
          id: randomUUID(),
          name: `${reg.email} · ${reg.client.slice(-5)}`,
          baseUrl: OPENAI_BASE,
        }
        account.registration = reg
        if (!existing) v.accounts.push(account)
        return account.id
      }),
    )
  }
  async credential(accountId: string, baseUrl: string) {
    const find = (v: Vault) => {
      const account = v.accounts.find((a) => a.id === accountId)
      if (
        !account ||
        account.baseUrl !== baseUrl ||
        (account.registration && baseUrl !== OPENAI_BASE)
      )
        throw new Error('账号或地址已更改，请重新绑定。')
      return account
    }
    let a = find(await this.read())
    if (a.registration && (a.registration.tokens?.expires ?? 0) < Date.now() + 60000) {
      a = await this.change(async (v) => {
        const current = find(v)
        if (!current.registration) throw new Error('请重新登录。')
        await renew(current.registration)
        return current
      })
    }
    const token = a.registration?.tokens?.access ?? a.key ?? ''
    if (!token && !a.registration && isLocalBaseUrl(a.baseUrl)) {
      return { token: '', oauth: false }
    }
    if (!token || (a.registration && !planEnabled(a.registration)))
      throw new Error('请重新登录账号并授权模型调用。')
    return { token, oauth: !!a.registration }
  }
  /** 只在用户点击时查询官方地址，其他账号不探测余额接口。 */
  async balance(id: string): Promise<AccountBalance> {
    const account = (await this.list()).accounts.find((a) => a.id === id)
    if (!account || !supportsBalance(account)) throw new Error('此账号不支持查询余额。')
    const { token } = await this.credential(account.id, account.baseUrl)
    const result = await fetch('https://api.deepseek.com/user/balance', {
      headers: { Authorization: `Bearer ${token}` },
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
    }).catch(() => {
      throw new Error('暂时无法连接余额服务。')
    })
    if (!result.ok) {
      await result.body?.cancel().catch(() => {})
      throw new Error(`查询余额失败 (HTTP ${result.status})`)
    }
    const data = await result.json().catch(() => null)
    const balances: AccountBalance['balances'] = []
    if (Array.isArray(data?.balance_infos)) {
      for (const entry of data.balance_infos) {
        const amount = entry?.total_balance
        const currency = entry?.currency
        if (
          (currency === 'CNY' || currency === 'USD') &&
          typeof amount === 'string' &&
          /^-?\d{1,20}(?:\.\d{1,12})?$/u.test(amount)
        )
          balances.push({ currency, amount })
      }
    }
    if (!balances.length || typeof data?.is_available !== 'boolean')
      throw new Error('余额数据不可用。')
    return { available: data.is_available, balances, checkedAt: Date.now() }
  }

  async models(id: string) {
    const a = (await this.list()).accounts.find((a) => a.id === id)
    if (!a) throw new Error('账号不存在。')
    const { token } = await this.credential(a.id, a.baseUrl)
    const isAnthropic =
      a.baseUrl === ANTHROPIC_BASE || a.baseUrl.toLowerCase().includes('anthropic.com')
    const isGemini =
      a.baseUrl === GEMINI_BASE ||
      (a.baseUrl.toLowerCase().includes('generativelanguage.googleapis.com') &&
        !a.baseUrl.toLowerCase().includes('/openai'))
    const headers: Record<string, string> = {}
    if (isAnthropic) {
      headers['anthropic-version'] = '2023-06-01'
      if (token) headers['x-api-key'] = token
    } else if (isGemini) {
      if (token) headers['x-goog-api-key'] = token
    } else if (token) {
      headers.Authorization = `Bearer ${token}`
    }
    const result = await fetch(`${a.baseUrl}/models`, {
      headers,
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
    }).catch(() => {
      throw new Error('暂时无法获取模型目录，请检查地址和网络。')
    })
    if (!result.ok) {
      await result.body?.cancel().catch(() => {})
      throw new Error(`模型目录请求失败 (HTTP ${result.status})`)
    }
    const body = await result.json().catch(() => null)
    const data: unknown = body?.models ?? body?.data
    if (!Array.isArray(data)) throw new Error('无法读取模型目录。')
    const models: { id: string; name: string }[] = []
    for (const entry of data) {
      const rawSlug =
        entry?.slug ??
        entry?.id ??
        (typeof entry?.name === 'string' ? entry.name.replace(/^models\//u, '') : undefined)
      const title = entry?.display_name ?? entry?.displayName ?? rawSlug
      if (
        typeof rawSlug === 'string' &&
        typeof title === 'string' &&
        (!token || (!rawSlug.includes(token) && !title.includes(token))) &&
        (!entry.visibility || entry.visibility === 'list')
      )
        models.push({ id: rawSlug, name: title })
    }
    return { models }
  }
}
