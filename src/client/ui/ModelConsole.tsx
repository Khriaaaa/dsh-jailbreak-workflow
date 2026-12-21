import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react'
import {
  ANTHROPIC_BASE,
  GEMINI_BASE,
  isLocalBaseUrl,
  type ModelAccount,
  type ModelApi,
  type ModelCatalog,
  type ModelProfile,
  type ModelTrace,
  OPENAI_BASE,
  type SaveModel,
} from '../../shared/models.ts'
import type { InstanceSummary } from '../../shared/runState.ts'
import type { StepNode } from '../../shared/types.ts'
import type { T } from '../i18n.ts'
import { errorMessage, type WorkflowRpc } from '../rpc.ts'
import { Icon } from './Icon.tsx'
import { AccountMeter, CallMetrics, RunMeter } from './ModelMetrics.tsx'
import css from './models.module.css'
import { cx } from './primitives.tsx'
import ui from './ui.module.css'

interface ModelContext {
  catalog: ModelCatalog
  update: (catalog: ModelCatalog) => void
  error: string
  t: T
  rpc: WorkflowRpc
  bind?: (step: string, id: string) => void
}
export const Models = createContext<ModelContext | null>(null)

export function useModels(rpc: WorkflowRpc, t: T, bind?: ModelContext['bind']) {
  const [catalog, setCatalog] = useState<ModelCatalog>({ profiles: [], accounts: [] })
  const [error, setError] = useState('')
  const serial = useRef(0)
  const update = useCallback((value: ModelCatalog) => {
    serial.current++
    setCatalog(value)
    setError('')
  }, [])
  useEffect(() => {
    const refresh = () => {
      const seq = ++serial.current
      void rpc.call('models/list', {}).then(
        (value) => {
          if (seq === serial.current) update(value)
        },
        (err) => {
          if (seq === serial.current) setError(errorMessage(err))
        },
      )
    }
    refresh()
    window.addEventListener('focus', refresh)
    return () => {
      serial.current++
      window.removeEventListener('focus', refresh)
    }
  }, [rpc, update])
  return useMemo(
    () => ({ catalog, update, error, t, rpc, bind }),
    [catalog, update, error, t, rpc, bind],
  )
}

export function StepModel({ step, value }: { step: string; value?: string }) {
  const models = useContext(Models)
  if (!models) return null
  const { catalog, t, bind } = models
  const found = catalog.profiles.find((p) => p.id === value)
  if (!bind && !value) return null
  return (
    <div className={cx(css.step, 'nodrag', 'nopan', 'nowheel')} data-bound={!!found}>
      <Icon name="modeAuto" size={13} />
      {bind ? (
        <select
          data-testid="wl-step-model"
          aria-label={`${t('model.bind')} · ${step}`}
          value={value ?? ''}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => bind(step, e.currentTarget.value)}
        >
          <option value="">{t('model.unbound')}</option>
          {value && !found && (
            <option value={value} disabled>
              {t('model.missing')}
            </option>
          )}
          {catalog.profiles.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} · {p.modelId}
              {catalog.profiles.some(
                (other) =>
                  other.id !== p.id && other.name === p.name && other.modelId === p.modelId,
              )
                ? ` · ${catalog.accounts.find((a) => a.id === p.accountId)?.name ?? p.provider}`
                : ''}
            </option>
          ))}
        </select>
      ) : (
        <span>{found?.name ?? t('model.missing')}</span>
      )}
    </div>
  )
}

type Tab = 'models' | 'accounts' | 'calls'
const button = cx(ui.btn, ui.small)
const icon = cx(button, ui.icon)

function safeHost(baseUrl: string): string {
  try {
    return new URL(baseUrl).host
  } catch {
    return baseUrl
  }
}

function editorDraft(account?: ModelAccount): SaveModel {
  const chatgpt = account?.kind === 'chatgpt'
  return {
    name: '',
    provider: chatgpt ? 'ChatGPT' : 'OpenAI',
    api: chatgpt ? 'responses' : 'chat',
    modelId: '',
    baseUrl: account?.baseUrl ?? OPENAI_BASE,
    accountId: account?.id,
  }
}

function ModelEditor({
  initial,
  close,
  models,
}: {
  initial: SaveModel
  close: () => void
  models: ModelContext
}) {
  const { t, rpc, catalog, update } = models
  const [draft, setDraft] = useState(initial)
  const [choices, setChoices] = useState<{ id: string; name: string }[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const providerList = useId()
  const modelList = useId()
  const patch = (values: Partial<SaveModel>) => setDraft((prev) => ({ ...prev, ...values }))
  const account = catalog.accounts.find((a) => a.id === draft.accountId)
  const oauth = account?.kind === 'chatgpt'
  const selectAccount = (id: string) => {
    const selected = catalog.accounts.find((a) => a.id === id)
    const next = editorDraft(selected)
    patch({
      ...next,
      name: draft.name,
      modelId: draft.modelId,
      key: '',
      provider: selected?.kind === 'chatgpt' ? 'ChatGPT' : oauth ? 'OpenAI' : draft.provider,
      api: selected?.kind === 'chatgpt' ? 'responses' : draft.api,
      baseUrl: selected?.baseUrl ?? draft.baseUrl,
    })
  }
  useEffect(() => {
    setChoices([])
    setError('')
    if (!oauth || !draft.accountId) return
    let live = true
    void rpc.call('models/catalog', { id: draft.accountId }).then(
      (result) => {
        if (live) setChoices(result.models)
      },
      (e) => {
        if (live) setError(errorMessage(e))
      },
    )
    return () => {
      live = false
    }
  }, [rpc, draft.accountId, oauth])
  const submit = async () => {
    setBusy(true)
    try {
      update(await rpc.call('models/save', draft))
      close()
    } catch (error) {
      setError(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }
  return (
    <form
      className={css.form}
      data-testid="wl-model-editor"
      autoComplete="off"
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
    >
      <div className={css.row}>
        <strong>{t(draft.id ? 'model.edit' : 'model.add')}</strong>
        <button type="button" className={icon} aria-label={t('common.close')} onClick={close}>
          <Icon name="x" size={14} />
        </button>
      </div>
      <label>
        {t('model.name')}
        <input
          className={ui.input}
          required
          name="name"
          value={draft.name}
          onChange={(e) => patch({ name: e.target.value })}
        />
      </label>
      <label>
        {t('model.account')}
        <select
          className={ui.input}
          name="account"
          value={draft.accountId ?? ''}
          onChange={(e) => selectAccount(e.target.value)}
        >
          <option value="">{t('model.newKey')}</option>
          {catalog.accounts.map((a) => (
            <option key={a.id} value={a.id} disabled={!a.enabled && a.kind === 'chatgpt'}>
              {a.name} · {a.kind === 'chatgpt' ? 'ChatGPT' : safeHost(a.baseUrl)}
            </option>
          ))}
        </select>
      </label>
      <div className={css.pair}>
        <label>
          {t('model.provider')}
          <input
            required
            name="provider"
            className={ui.input}
            value={draft.provider}
            readOnly={oauth}
            list={providerList}
            onChange={(e) => {
              const provider = e.target.value
              const preset: { baseUrl?: string; api?: ModelApi } =
                provider === 'DeepSeek'
                  ? { baseUrl: 'https://api.deepseek.com/v1', api: 'chat' }
                  : provider === 'OpenAI'
                    ? { baseUrl: OPENAI_BASE }
                    : provider === 'Anthropic'
                      ? { baseUrl: ANTHROPIC_BASE, api: 'anthropic' }
                      : provider === 'Gemini'
                        ? { baseUrl: GEMINI_BASE, api: 'gemini' }
                        : provider === 'Ollama'
                          ? { baseUrl: 'http://127.0.0.1:11434/v1', api: 'chat' }
                          : provider === 'Cockpit Tools'
                            ? { baseUrl: '', api: 'responses' }
                            : {}
              const nextBase = preset.baseUrl ?? draft.baseUrl
              const keepAccount = account && account.baseUrl === nextBase
              patch({
                provider,
                baseUrl: nextBase,
                ...(preset.api ? { api: preset.api } : {}),
                ...(keepAccount ? {} : { accountId: undefined }),
              })
            }}
          />
        </label>
        <datalist id={providerList}>
          <option value="OpenAI" />
          <option value="DeepSeek" />
          <option value="Anthropic" />
          <option value="Gemini" />
          <option value="Ollama" />
          <option value="Cockpit Tools" />
          <option value={t('model.manual')} />
        </datalist>
        <label>
          {t('model.api')}
          <select
            name="api"
            className={ui.input}
            value={draft.api}
            disabled={oauth}
            onChange={(e) => {
              const val = e.target.value
              const nextApi: ModelApi =
                val === 'chat' || val === 'responses' || val === 'anthropic' || val === 'gemini'
                  ? val
                  : 'chat'
              patch({ api: nextApi })
            }}
          >
            <option value="chat">{t('model.chat')}</option>
            <option value="responses">Responses</option>
            <option value="anthropic">Anthropic Messages</option>
            <option value="gemini">Gemini</option>
          </select>
        </label>
      </div>
      {draft.provider === 'Cockpit Tools' && <small>{t('model.gateway')}</small>}
      <label>
        Base URL
        <input
          className={ui.input}
          name="baseUrl"
          required
          type="url"
          readOnly={oauth}
          value={draft.baseUrl}
          onChange={(e) => {
            const nextBase = e.target.value
            const keepAccount = account && account.baseUrl === nextBase.trim()
            patch({ baseUrl: nextBase, ...(keepAccount ? {} : { accountId: undefined }) })
          }}
        />
      </label>
      {!oauth && (
        <>
          {!account && (
            <label>
              {t('model.accountName')}
              <input
                className={ui.input}
                name="accountName"
                value={draft.accountName ?? ''}
                onChange={(e) => patch({ accountName: e.target.value })}
              />
            </label>
          )}
          <label>
            {t('model.key')}
            <input
              className={ui.input}
              name="key"
              type="password"
              autoComplete="new-password"
              value={draft.key ?? ''}
              required={!account?.connected && !isLocalBaseUrl(draft.baseUrl)}
              placeholder={account?.connected ? t('model.keep') : ''}
              onChange={(e) => patch({ key: e.target.value })}
            />
          </label>
        </>
      )}
      <label>
        Model ID
        <input
          className={ui.input}
          name="modelId"
          required
          list={modelList}
          value={draft.modelId}
          onChange={(e) => patch({ modelId: e.target.value })}
        />
      </label>
      <datalist id={modelList}>
        {choices.map((item) => (
          <option key={item.id} value={item.id}>
            {item.name}
          </option>
        ))}
      </datalist>
      {account?.enabled && !oauth && (
        <button
          type="button"
          className={cx(button, ui.soft)}
          onClick={() =>
            void rpc.call('models/catalog', { id: account.id }).then(
              (result) => setChoices(result.models),
              (e) => setError(errorMessage(e)),
            )
          }
        >
          {t('model.getModels')}
        </button>
      )}
      {choices.length > 0 && (
        <select
          aria-label={t('model.choose')}
          className={ui.input}
          value={draft.modelId}
          onChange={(e) => patch({ modelId: e.target.value })}
        >
          <option value="">{t('model.choose')}</option>
          {choices.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
      )}
      {error && (
        <div role="alert" className={css.error}>
          {error}
        </div>
      )}
      <small>{t('model.noBind')}</small>
      <div className={css.row}>
        <button type="button" className={button} onClick={close}>
          {t('common.cancel')}
        </button>
        <button
          className={cx(ui.btn, ui.primary)}
          type="submit"
          disabled={busy}
          data-testid="wl-model-save"
        >
          {t('model.save')}
        </button>
      </div>
    </form>
  )
}

type ReportCall = (trace: ModelTrace, first: boolean, changed: boolean, follow: boolean) => void

function useTrace(id: string | undefined, rpc: WorkflowRpc, onCallChange: ReportCall) {
  const reported = useRef(0)
  const [follow, setFollow] = useState(true)
  const following = useRef(follow)
  following.current = follow
  const [index, setIndex] = useState<number>()
  const [trace, setTrace] = useState<ModelTrace | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let live = true
    let timer: number
    let since: number | undefined
    if (!id) return
    const poll = async () => {
      try {
        const value = await rpc.call('models/trace', { id, index, since })
        if (!live) return
        setError('')
        if (value) {
          setTrace(value)
          onCallChange(
            value,
            reported.current === 0,
            reported.current !== value.revision,
            following.current,
          )
          reported.current = value.revision
          since = value.revision
          if (value.status !== 'running') return
        } else if (since === undefined) {
          setTrace(null)
          return
        }
      } catch (e) {
        if (live) setError(errorMessage(e))
      }
      if (live) timer = window.setTimeout(poll, 650)
    }
    void poll()
    return () => {
      live = false
      window.clearTimeout(timer)
    }
  }, [id, rpc, index, onCallChange])
  const stop = () => {
    if (id) void rpc.call('models/stop', { id }).catch((e) => setError(errorMessage(e)))
  }
  const toggleFollow = () => {
    setFollow(!follow)
    if (trace) onCallChange(trace, false, false, !follow)
  }
  return { trace, index, setIndex, error, stop, follow, toggleFollow }
}

function Calls({ calls, t }: { calls: ReturnType<typeof useTrace>; t: T }) {
  const { trace, index, setIndex, error } = calls
  const call = trace?.call
  return (
    <div className={css.section} data-testid="wl-model-calls">
      {error && (
        <div role="alert" className={css.error}>
          {error}
        </div>
      )}
      {trace ? (
        <>
          {call && (
            <>
              <div className={css.callPicker}>
                <select
                  className={ui.input}
                  aria-label={t('model.calls')}
                  value={index ?? -1}
                  onChange={(e) => setIndex(+e.target.value < 0 ? undefined : +e.target.value)}
                >
                  <option value={-1}>
                    {t('model.latest')} · {trace.steps.length}
                  </option>
                  {trace.steps.map((title, i) => (
                    <option key={String(i) + title} value={i}>
                      {i + 1}. {title}
                    </option>
                  ))}
                </select>
                <label className={css.follow}>
                  <input type="checkbox" checked={calls.follow} onChange={calls.toggleFollow} />
                  {t('model.follow')}
                </label>
              </div>
              <div className={css.callHead}>
                <strong>
                  {trace.index + 1}. {call.title}
                  {call.round && call.round > 1
                    ? ` · ${t('model.round').replace('{n}', String(call.round))}`
                    : ''}
                </strong>
                <span>
                  {call.name} · {call.modelId}
                </span>
                <small>
                  {call.provider} · {call.api} · {call.account}
                </small>
              </div>
              <CallMetrics call={call} t={t} live={trace.status === 'running'} />
              {!!call.sources?.length && (
                <div className={css.sources}>
                  <span>{t('model.from')}</span>
                  {call.sources.map((source) => (
                    <button
                      key={`${source.index}:${source.step}`}
                      type="button"
                      className={button}
                      onClick={() => setIndex(source.index)}
                    >
                      {trace.steps[source.index] ?? source.step} ·{' '}
                      {t('model.round').replace('{n}', String(source.round))}
                    </button>
                  ))}
                </div>
              )}
              <details open>
                <summary>{t('model.sent')}</summary>
                <pre data-testid="wl-model-input">{call.input}</pre>
              </details>
              <details open>
                <summary>{t('model.received')}</summary>
                <pre data-testid="wl-model-output">
                  {call.output ??
                    call.error ??
                    (trace.status === 'running' ? t('model.waiting') : '—')}
                </pre>
              </details>
            </>
          )}
          {trace.error && (!call?.error || call.output !== undefined) && (
            <div className={css.error} role="alert">
              {trace.error}
            </div>
          )}
        </>
      ) : (
        <small>{t('model.idle')}</small>
      )}
    </div>
  )
}

function Accounts({
  models,
  add,
  trace,
}: {
  models: ModelContext
  add: (draft: SaveModel) => void
  trace: ModelTrace | null
}) {
  const { catalog, t, rpc, update } = models
  const [pending, setPending] = useState<{ url: string; attempt: string }>()
  const [rename, setRename] = useState<ModelAccount>()
  const [remove, setRemove] = useState<string>()
  const [error, setError] = useState('')
  const fail = (e: unknown) => setError(errorMessage(e))
  const login = async (id?: string) => {
    setError('')
    try {
      const data = await rpc.call('models/login', { id })
      setPending(data)
      window.open(data.url, '_blank', 'noopener,noreferrer')
    } catch (e) {
      fail(e)
    }
  }
  useEffect(() => {
    if (!pending) return
    let live = true
    let timer: number
    const { attempt } = pending
    const poll = async () => {
      const value = await rpc.call('models/status', { attempt })
      if (!live) return
      if (value.status === 'pending') {
        timer = window.setTimeout(() => void poll().catch(fail), 1000)
        return
      }
      setPending(undefined)
      if (value.status === 'done') update(await rpc.call('models/list', {}))
      else setError(t('model.authFailed'))
    }
    void poll().catch(fail)
    return () => {
      live = false
      window.clearTimeout(timer)
      void rpc.call('models/status', { attempt, cancel: true }).catch(() => {})
    }
  }, [pending, rpc, t, update])
  const act = async (id: string, action: 'rename' | 'logout' | 'delete', name?: string) => {
    try {
      const next = await rpc.call('models/account', { id, action, name })
      update(next)
      setRename(undefined)
      setRemove(undefined)
      setError(next.revocationFailed ? t('model.revoke') : '')
    } catch (e) {
      fail(e)
    }
  }
  return (
    <div className={css.section}>
      {pending ? (
        <>
          <a href={pending.url} target="_blank" rel="noreferrer">
            {t('model.openLogin')}
          </a>
          <small>{t('model.authHint')}</small>
          <button type="button" className={button} onClick={() => setPending(undefined)}>
            {t('common.cancel')}
          </button>
        </>
      ) : (
        <button
          type="button"
          className={cx(ui.btn, ui.soft)}
          data-testid="wl-chatgpt-login"
          onClick={() => void login()}
        >
          {t('model.signIn')}
        </button>
      )}
      {!pending && (
        <button
          type="button"
          className={button}
          data-testid="wl-cockpit"
          onClick={() =>
            add({ ...editorDraft(), provider: 'Cockpit Tools', baseUrl: '', api: 'responses' })
          }
        >
          {t('model.cockpit')}
        </button>
      )}
      <small>{t('model.accountHint')}</small>
      {error && (
        <div className={css.error} role="alert">
          {error}
        </div>
      )}
      {catalog.accounts.map((a) => (
        <div key={a.id} className={css.account}>
          {rename?.id === a.id ? (
            <form
              className={css.row}
              onSubmit={(e) => {
                e.preventDefault()
                void act(a.id, 'rename', rename.name)
              }}
            >
              <input
                aria-label={t('model.rename')}
                className={ui.input}
                required
                value={rename.name}
                onChange={(e) => setRename({ ...a, name: e.target.value })}
              />
              <button type="submit" className={button}>
                {t('model.save')}
              </button>
              <button
                type="button"
                className={icon}
                aria-label={t('common.cancel')}
                onClick={() => setRename(undefined)}
              >
                <Icon name="x" size={13} />
              </button>
            </form>
          ) : (
            <div className={css.row}>
              <strong>{a.name}</strong>
              <button
                type="button"
                aria-label={t('model.rename')}
                className={icon}
                onClick={() => setRename(a)}
              >
                <Icon name="pencil" size={13} />
              </button>
            </div>
          )}
          <small>
            {a.kind === 'chatgpt' ? 'ChatGPT' : safeHost(a.baseUrl)} ·{' '}
            {t(
              !a.connected
                ? 'model.signedOut'
                : !a.enabled
                  ? 'model.planOff'
                  : a.kind === 'key'
                    ? 'model.keySaved'
                    : 'model.signedIn',
            )}
          </small>
          <AccountMeter
            account={a}
            stats={trace?.metrics?.accounts.find((s) => s.accountId === a.id)}
            rpc={rpc}
            t={t}
          />
          {a.kind === 'chatgpt' && (
            <a href="https://chatgpt.com/#settings/Usage" target="_blank" rel="noreferrer">
              {t('model.usage')}
            </a>
          )}
          {remove === a.id ? (
            <>
              <small>{t('model.deleteAccount').replace('{name}', a.name)}</small>
              <div className={css.row}>
                <button type="button" className={button} onClick={() => setRemove(undefined)}>
                  {t('common.cancel')}
                </button>
                <button type="button" className={button} onClick={() => void act(a.id, 'delete')}>
                  {t('model.remove')}
                </button>
              </div>
            </>
          ) : (
            <div className={css.actions}>
              {a.enabled && (
                <button type="button" className={button} onClick={() => add(editorDraft(a))}>
                  <Icon name="plus" size={13} />
                  {t('model.add')}
                </button>
              )}
              {a.kind === 'chatgpt' && !a.enabled && a.connected && (
                <button type="button" className={button} onClick={() => void act(a.id, 'logout')}>
                  {t('model.logout')}
                </button>
              )}
              {a.kind === 'chatgpt' && (
                <button
                  type="button"
                  className={button}
                  disabled={!!pending}
                  onClick={() => (a.enabled ? void act(a.id, 'logout') : void login(a.id))}
                >
                  {t(a.enabled ? 'model.logout' : 'model.loginAgain')}
                </button>
              )}
              <button
                type="button"
                className={icon}
                aria-label={t('common.delete')}
                onClick={() => setRemove(a.id)}
              >
                <Icon name="trash" size={13} />
              </button>
            </div>
          )}
        </div>
      ))}
    </div>
  )
}

interface ConsoleProps {
  onCallChange: ReportCall
  step?: StepNode
  runId?: string
  summary?: InstanceSummary
  tryStep?: (id: string) => void
  starting?: boolean
  partial?: boolean
}
export function ModelConsole(props: ConsoleProps) {
  const models = useContext(Models)
  if (!models) return null
  return <ConsoleBody {...props} models={models} />
}
function ConsoleBody({
  models,
  step,
  runId,
  summary,
  tryStep,
  starting,
  partial,
  onCallChange,
}: ConsoleProps & { models: ModelContext }) {
  const { t, rpc, catalog, update, bind } = models
  const calls = useTrace(runId, rpc, onCallChange)
  const [tab, setTab] = useState<Tab>(runId ? 'calls' : 'models')
  const [draft, setDraft] = useState<SaveModel>()
  const [remove, setRemove] = useState<ModelProfile>()
  const [error, setError] = useState('')
  const [collapsed, setCollapsed] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const select = (value: Tab) => {
    setTab(value)
    setRemove(undefined)
    setError('')
  }
  const active = step?.data.modelRef
  const tabs: Tab[] = runId ? ['calls', 'models', 'accounts'] : ['models', 'accounts']
  return (
    <aside
      className={cx(ui.panel, css.console)}
      data-testid="wl-model-console"
      data-expanded={!!draft || expanded}
      data-collapsed={collapsed}
      aria-label={t('model.title')}
    >
      <header className={css.heading}>
        <button
          type="button"
          className={cx(ui.btn, css.title)}
          data-testid="wl-model-toggle"
          aria-expanded={!collapsed}
          onClick={() => setCollapsed(!collapsed)}
        >
          <Icon name="modeAuto" size={16} />
          {t('model.title')}
          <Icon name={collapsed ? 'chevronDown' : 'chevronUp'} size={13} />
        </button>
        {!collapsed && (
          <button
            type="button"
            className={icon}
            aria-label={t(expanded ? 'model.collapse' : 'model.view')}
            onClick={() => setExpanded(!expanded)}
          >
            <Icon name={expanded ? 'panel' : 'expand'} size={14} />
          </button>
        )}
      </header>
      <div hidden={collapsed} className={css.body}>
        {runId && !draft && (
          <RunMeter trace={calls.trace} summary={summary} t={t} stop={calls.stop} />
        )}
        {draft ? (
          <ModelEditor
            initial={draft}
            models={models}
            close={() => {
              setDraft(undefined)
              select('models')
            }}
          />
        ) : (
          <>
            <nav className={css.tabs}>
              {tabs.map((key) => (
                <button
                  type="button"
                  key={key}
                  aria-pressed={tab === key}
                  data-testid={`wl-model-${key}`}
                  onClick={() => select(key)}
                >
                  {t(
                    key === 'calls'
                      ? 'model.calls'
                      : key === 'accounts'
                        ? 'model.accounts'
                        : 'model.models',
                  )}
                </button>
              ))}
            </nav>
            {(models.error || error) && (
              <div className={css.error} role="alert">
                {models.error || error}
              </div>
            )}
            {tab === 'accounts' ? (
              <Accounts models={models} add={setDraft} trace={calls.trace} />
            ) : tab === 'calls' && runId ? (
              <Calls calls={calls} t={t} />
            ) : (
              <div className={css.section}>
                <div className={css.row}>
                  <strong>
                    {t('model.provider')} · {catalog.profiles.length}
                  </strong>
                  <button
                    type="button"
                    className={cx(button, ui.primary)}
                    data-testid="wl-model-add"
                    onClick={() => setDraft(editorDraft())}
                  >
                    <Icon name="plus" size={13} />
                    {t('model.add')}
                  </button>
                </div>
                {bind && (
                  <small>
                    {step
                      ? t('model.target').replace('{step}', step.data.label || step.id)
                      : t(catalog.profiles.length ? 'model.select' : 'model.empty')}
                  </small>
                )}
                <div>
                  {catalog.profiles.map((profile) => {
                    const account = catalog.accounts.find((a) => a.id === profile.accountId)
                    return (
                      <div
                        key={profile.id}
                        className={css.item}
                        data-selected={active === profile.id}
                      >
                        <button
                          type="button"
                          className={css.binding}
                          data-testid="wl-model-bind"
                          disabled={!step || !bind}
                          onClick={() => step && bind?.(step.id, profile.id)}
                        >
                          <strong>
                            {active === profile.id && <Icon name="check" size={13} />}{' '}
                            {profile.name}
                          </strong>
                          <span>
                            {profile.provider} · {profile.modelId}
                          </span>
                          <small>
                            {profile.api} · {account?.name} ·{' '}
                            {t(
                              account?.enabled
                                ? account.kind === 'key'
                                  ? 'model.keySaved'
                                  : 'model.signedIn'
                                : 'model.missing',
                            )}
                          </small>
                        </button>
                        <button
                          type="button"
                          className={icon}
                          aria-label={t('model.edit')}
                          data-testid="wl-model-edit"
                          onClick={() => setDraft(profile)}
                        >
                          <Icon name="pencil" size={13} />
                        </button>
                        <button
                          type="button"
                          className={icon}
                          aria-label={t('common.delete')}
                          onClick={() => setRemove(profile)}
                        >
                          <Icon name="trash" size={13} />
                        </button>
                      </div>
                    )
                  })}
                </div>
                {remove && (
                  <div className={css.account}>
                    <small>{t('model.deleteModel').replace('{name}', remove.name)}</small>
                    <div className={css.row}>
                      <button type="button" className={button} onClick={() => setRemove(undefined)}>
                        {t('common.cancel')}
                      </button>
                      <button
                        type="button"
                        className={button}
                        onClick={() =>
                          void rpc.call('models/delete', { id: remove.id }).then(
                            (next) => {
                              update(next)
                              setRemove(undefined)
                            },
                            (e) => setError(errorMessage(e)),
                          )
                        }
                      >
                        {t('model.remove')}
                      </button>
                    </div>
                  </div>
                )}
                {step && active && tryStep && (
                  <button
                    type="button"
                    className={cx(ui.btn, ui.soft)}
                    data-testid="wl-model-try"
                    data-tip={t('model.tryHint')}
                    disabled={starting}
                    onClick={() => tryStep(step.id)}
                  >
                    <Icon name="play" size={13} />
                    {t('model.test')}
                  </button>
                )}
                {partial && <small className={css.warning}>{t('model.needsAll')}</small>}
                {!runId && (
                  <div className={css.hint}>
                    <Icon name="modeSerial" size={16} />
                    <small>{t(catalog.profiles.length ? 'model.scope' : 'model.legacy')}</small>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </aside>
  )
}
