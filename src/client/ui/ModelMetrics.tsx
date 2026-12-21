import { useEffect, useState } from 'react'
import {
  type AccountBalance,
  type AccountUsage,
  type ModelAccount,
  type ModelCall,
  type ModelTrace,
  supportsBalance,
} from '../../shared/models.ts'
import type { InstanceSummary } from '../../shared/runState.ts'
import type { T } from '../i18n.ts'
import { shortTime } from '../model/time.ts'
import { errorMessage, type WorkflowRpc } from '../rpc.ts'
import { Icon } from './Icon.tsx'
import css from './models.module.css'
import { cx } from './primitives.tsx'
import ui from './ui.module.css'

/** 只更新计时文字，不为显示秒数刷新画布或额外查询调用记录。 */
function Elapsed({ start, end, live }: { start: number; end?: number; live: boolean }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (!live || end !== undefined) return
    setNow(Date.now())
    const timer = window.setInterval(() => setNow(Date.now()), 500)
    return () => window.clearInterval(timer)
  }, [live, start, end])
  if (end === undefined && !live) return <>—</>
  const ms = Math.max(0, (end ?? now) - start)
  if (ms < 1000 && end !== undefined) return <>{ms} ms</>
  if (ms < 60000) return <>{(ms / 1000).toFixed(1)} s</>
  const seconds = Math.floor(ms / 1000)
  return (
    <>
      {Math.floor(seconds / 60)} min {seconds % 60} s
    </>
  )
}

function Usage({ entries, t }: { entries: AccountUsage[]; t: T }) {
  let calls = 0,
    tokens = 0,
    reported = 0
  for (const entry of entries) {
    calls += entry.calls
    reported += entry.reported
    tokens += entry.tokens
  }
  const label = reported === 0 ? '—' : (reported < calls ? '≥ ' : '') + tokens.toLocaleString()
  return (
    <>
      <span>{t('model.requests').replace('{n}', String(calls))}</span>
      <span title={reported < calls ? t('model.partialUsage') : t('model.tokenHint')}>
        {label} Token
      </span>
    </>
  )
}

export function RunMeter({
  trace,
  summary,
  t,
  stop,
}: {
  trace: ModelTrace | null
  summary?: InstanceSummary
  t: T
  stop: () => void
}) {
  const stats = trace?.metrics
  const total = stats?.total ?? summary?.total
  const done = stats ? stats.completed + stats.skipped : summary?.done
  const status = trace?.status ?? summary?.status
  if (!trace && !status) return null
  const label = trace
    ? t(`model.${trace.status}`)
    : status === 'cancelled'
      ? t('model.cancelled')
      : status
        ? t(`run.status.${status}`)
        : ''
  const active = trace?.status === 'running' ? trace.steps.at(-1) : undefined
  const progress =
    total && done !== undefined
      ? { done, total, pct: Math.min(100, Math.floor((100 * done) / total)) }
      : undefined
  return (
    <section
      className={css.meter}
      data-status={status}
      aria-label={t('model.progress')}
      data-testid="wl-model-progress"
    >
      <div className={css.meterTitle}>
        <strong className={css.status} data-status={status} aria-live="polite">
          <span>
            {label}
            {active ? ` · ${active}` : ''}
          </span>
        </strong>
        {progress && (
          <span className={css.count}>
            {t('model.steps').replace('{n}', `${progress.done}/${progress.total}`)}{' '}
            <b>{progress.pct}%</b>
          </span>
        )}
        {trace?.status === 'running' && (
          <button
            className={cx(ui.btn, ui.small)}
            type="button"
            onClick={stop}
            aria-label={t('model.stop')}
            title={t('model.stop')}
          >
            <Icon name="stop" size={12} />
            {t('model.stop')}
          </button>
        )}
      </div>
      {progress && (
        <progress aria-label={t('model.progress')} max={progress.total} value={progress.done} />
      )}
      {stats && (
        <div className={css.totals} data-testid="wl-model-totals">
          <span>
            {t('model.elapsed')}{' '}
            <Elapsed start={stats.startedAt} end={stats.endedAt} live={status === 'running'} />
          </span>
          <Usage entries={stats.accounts} t={t} />
          {stats.single && <span>{t('model.test')}</span>}
          {stats.skipped > 0 && (
            <span>
              {t('run.status.skipped')} {stats.skipped}
            </span>
          )}
        </div>
      )}
    </section>
  )
}

export function CallMetrics({ call, live, t }: { call: ModelCall; live: boolean; t: T }) {
  if (!call.startedAt) return null
  const { usage } = call
  const elapsed = call.endedAt === undefined ? 0 : call.endedAt - call.startedAt
  const speed =
    elapsed > 0 && usage?.output !== undefined
      ? ((usage.output * 1000) / elapsed).toFixed(1)
      : undefined
  const totalOnly = usage && usage.input === undefined && usage.output === undefined
  return (
    <dl className={css.performance} data-testid="wl-model-performance">
      <div>
        <dt>{t('model.latency')}</dt>
        <dd>
          <Elapsed start={call.startedAt} end={call.endedAt} live={live} />
        </dd>
      </div>
      <div title={usage ? t('model.tokenHint') : t('model.partialUsage')}>
        <dt>{totalOnly ? 'Token' : t('model.ioTokens')}</dt>
        <dd>
          {totalOnly
            ? usage.total.toLocaleString()
            : `${usage?.input?.toLocaleString() ?? '—'} / ${usage?.output?.toLocaleString() ?? '—'}`}
        </dd>
      </div>
      <div title={t('model.speedHint')}>
        <dt>{t('model.speed')}</dt>
        <dd>{speed === undefined ? '—' : `${speed} t/s`}</dd>
      </div>
    </dl>
  )
}

export function AccountMeter({
  account,
  stats,
  rpc,
  t,
}: {
  account: ModelAccount
  stats?: AccountUsage
  rpc: WorkflowRpc
  t: T
}) {
  const [balance, setBalance] = useState<AccountBalance>()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const check = async () => {
    setLoading(true)
    setError('')
    try {
      setBalance(await rpc.call('models/balance', { id: account.id }))
    } catch (e) {
      setBalance(undefined)
      setError(errorMessage(e))
    } finally {
      setLoading(false)
    }
  }
  return (
    <>
      {stats && (
        <div className={css.totals} data-testid="wl-account-usage">
          <span>{t('model.thisRun')}</span>
          <Usage entries={[stats]} t={t} />
        </div>
      )}
      {supportsBalance(account) && (
        <div className={css.row}>
          {balance && (
            <div className={css.balance} aria-live="polite">
              <strong>
                {balance.balances.map((b) => `${b.currency} ${b.amount}`).join(' · ')}
              </strong>
              <small>
                {balance.available ? t('model.balance') : t('model.noBalance')} ·{' '}
                {shortTime(balance.checkedAt)}
              </small>
            </div>
          )}
          <button
            className={cx(ui.btn, ui.small)}
            type="button"
            disabled={loading}
            onClick={() => void check()}
            data-testid="wl-check-balance"
          >
            <Icon name="reload" size={12} />
            {t(loading ? 'model.loading' : balance ? 'model.refreshBalance' : 'model.checkBalance')}
          </button>
          {error && (
            <div className={css.error} role="alert">
              {error}
            </div>
          )}
        </div>
      )}
    </>
  )
}
