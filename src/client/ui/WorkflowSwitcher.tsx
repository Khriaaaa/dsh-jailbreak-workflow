/**
 * dsh-jailbreak-workflow — 顶栏左边的工作流名字与它的下拉：切换、改名、删除、新建。
 *
 * 改名和删除挂在列表的每一行上（见 {@link WorkflowRow}），哪张都能直接改，不用先切过去；
 * 底下只留跟「正开着的这张」有关的「从磁盘重新加载」和「新建」。
 * 双击顶栏上的名字、或刚新建好时，名字就地变成输入框改正开着的这张。
 *
 * @module @minglink/dsh-jailbreak-workflow/client/ui/WorkflowSwitcher
 */

import { useEffect, useMemo, useRef, useState } from 'react'
import type { Runs } from '../app/useRuns.ts'
import type { Workflow } from '../app/useWorkflow.ts'
import type { T } from '../i18n.ts'
import { claimRowKey, forgetRowKey, resolveRowKeys } from '../model/rowKeys.ts'
import {
  currentFirst,
  filterRuns,
  filterWorkflows,
  normalizeNeedle,
  RUNS_SHOWN,
  visibleRuns,
  visibleWorkflows,
  WORKFLOWS_SHOWN,
} from '../model/switcherSearch.ts'
import { useConfirm } from './Confirm.tsx'
import { EditActions } from './EditActions.tsx'
import { Icon } from './Icon.tsx'
import { ListThumb, SwapIcon, SwapText, useLineExit, useResizeFlip } from './motion.tsx'
import { cx, Popover } from './primitives.tsx'
import { RunMenuRow, runSearchTexts } from './RunTopBar.tsx'
import run from './run.module.css'
import css from './topbar.module.css'
import ui from './ui.module.css'
import { deleteDesc, WorkflowRow } from './WorkflowRow.tsx'

export interface WorkflowSwitcherProps {
  t: T
  wf: Workflow
  /** 本会话的工作流实例（下拉里「本会话的实例」那一段）。 */
  runs: Runs
  onOpenRun(id: string): void
  /** 打开一张工作流：模板编辑里切图，实例视图里先回到模板编辑再切。 */
  onOpenWorkflow(name: string): void
  /** 新建一张工作流（并进入编辑）。 */
  onNewWorkflow(): void
  /** 实例视图里「从磁盘重新加载」：重读这个实例（模板编辑里重读正开着的这张，用 `wf.reload`）。 */
  onReloadRun(): void
  /** 在实例视图里用：正在看的实例，与触发器里的内容；不给 = 模板编辑（触发器是工作流名字）。 */
  run?: { id: string; trigger(open: boolean): React.ReactNode }
}

/** 展开或搜索命中很多条目时按页增量渲染，避免单次在下拉里挂载上千行 DOM。 */
const SWITCHER_PAGE = 80

export function WorkflowSwitcher(props: WorkflowSwitcherProps): React.JSX.Element {
  const { t, wf } = props
  const { state, catalog } = wf
  const inRun = props.run !== undefined
  /** 正开着的这张模板；在实例视图里没有「正开着的」。 */
  const current = inRun ? null : state.name
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  /** 实例那一组展开到全部（默认只露最近几个）。 */
  const [runsExpanded, setRunsExpanded] = useState(false)
  /** 工作流那一组展开到全部（默认只露最近 {@link WORKFLOWS_SHOWN} 个）。 */
  const [workflowsExpanded, setWorkflowsExpanded] = useState(false)
  const [runsPage, setRunsPage] = useState(SWITCHER_PAGE)
  const [wfPage, setWfPage] = useState(SWITCHER_PAGE)
  /** 顶栏上的名字正在改（只改正开着的这张）。 */
  const [renaming, setRenaming] = useState(false)
  /** 下拉里正在改名的那一行。 */
  const [editing, setEditing] = useState<string | null>(null)
  /**
   * 改过名的行沿用旧名字当 React 的键（新名字 → 旧键）：行是同一个元素，改完原地换回文字、顺着新排位滑过去，
   * 不会被当成新挂上的一项重放「依次浮出」（那是名字一闪的来源）。
   */
  const rowKeys = useRef(new Map<string, string>())
  /** 删除确认卡指着哪一行；卡片挂在那一行的删除按钮上，下拉不收。 */
  const [doomed, setDoomed] = useState<string | null>(null)
  const remove = useConfirm<HTMLButtonElement>()
  /** 用鼠标点开了一张：下拉先不收，让人看到「已切过去」，鼠标移出去再收。 */
  const [lingering, setLingering] = useState(false)
  /** 刚点过「从磁盘重新加载」：图标换成对勾、字换成「已重新加载」，一会儿换回来（同实例顶栏的「复制路径」）。 */
  const [reloaded, setReloaded] = useState(false)
  const reloadedTimer = useRef(0)
  useEffect(() => () => window.clearTimeout(reloadedTimer.current), [])

  // 刚建好的工作流：直接进入改名，名字全选，敲字即覆盖。
  useEffect(() => {
    if (inRun || wf.fresh === null || wf.fresh !== state.name) return
    wf.clearFresh()
    setRenaming(true)
  }, [inRun, wf.fresh, state.name, wf.clearFresh])

  const close = (): void => {
    setOpen(false)
    setQuery('')
    setRunsExpanded(false)
    setWorkflowsExpanded(false)
    setRunsPage(SWITCHER_PAGE)
    setWfPage(SWITCHER_PAGE)
    setEditing(null)
    setLingering(false)
  }

  /**
   * 点中一行：用鼠标点的，下拉先留着，让人看到已经切过去，鼠标移出再收；键盘、触屏立刻收起。
   * 模板编辑和实例视图共用同一个顶栏，切过去下拉也还在。
   */
  const choose = (event: React.MouseEvent): void => {
    if ((event.nativeEvent as PointerEvent).pointerType === 'mouse') setLingering(true)
    else close()
  }

  const workflows = catalog?.workflows ?? []
  const needle = normalizeNeedle(query)
  const searching = needle !== ''
  const filtered = useMemo(
    () =>
      filterWorkflows(
        [...workflows].sort((a, b) => b.updatedAt - a.updatedAt),
        needle,
      ),
    [workflows, needle],
  )
  const matchedRuns = useMemo(
    () =>
      filterRuns(currentFirst(props.runs.list, props.runs.current), needle, (item) =>
        runSearchTexts(t, item),
      ),
    [props.runs.list, props.runs.current, needle, t],
  )
  const activeRun = props.run?.id ?? null
  const { shown: allShownRuns, hidden: hiddenRuns } = visibleRuns(matchedRuns, {
    expanded: runsExpanded || searching,
    active: activeRun,
  })
  const shownRuns =
    allShownRuns.length <= runsPage
      ? allShownRuns
      : allShownRuns.filter((item, index) => index < runsPage || item.id === activeRun)
  const moreRuns = Math.max(0, allShownRuns.length - shownRuns.length)
  /**
   * 折叠靠的是 `key` 的稳定：改名过的行沿用旧键（{@link resolveRowKeys}），所以键必须按**整表**线性算一次，
   * 再把可见的那几行挑出来。反过来（先切片再算键）会让「显示全部」一展开就被当成新挂载、
   * 把整组依次浮出重放一遍。
   */
  const rowNames = filtered.map((entry) => entry.name)
  const resolvedKeys = resolveRowKeys(rowKeys.current, rowNames)
  const keyed = filtered.map((entry, index) => ({
    key: resolvedKeys[index] ?? entry.name,
    name: entry.name,
    entry,
  }))
  const { shown: allShownWorkflows, hidden: hiddenWorkflows } = visibleWorkflows(keyed, {
    expanded: workflowsExpanded || searching,
    current,
  })
  const shownWorkflows =
    allShownWorkflows.length <= wfPage
      ? allShownWorkflows
      : allShownWorkflows.filter((item, index) => index < wfPage || item.name === current)
  const moreWorkflows = Math.max(0, allShownWorkflows.length - shownWorkflows.length)
  /** 工作流多到要折叠；搜索时全部摊开，不折。 */
  const wfFoldable = !searching && keyed.length > WORKFLOWS_SHOWN + 1
  /** 实例多到要折叠；搜索时全部摊开，不折。 */
  const foldable = !searching && matchedRuns.length > RUNS_SHOWN + 1
  /** 本会话有实例：两组各带一个标题；一个实例都没有就只有工作流，不加标题。 */
  const grouped = props.runs.list.length > 0
  const flip = useResizeFlip()
  const thumbLayout = [
    current ?? '',
    activeRun ?? '',
    shownRuns.map((item) => item.id).join(','),
    shownWorkflows.map((row) => row.entry.name).join(','),
  ].join('|')
  const doomedEntry = workflows.find((entry) => entry.name === doomed)

  return (
    <Popover
      open={open}
      onClose={close}
      hold={editing !== null || remove.open}
      onLeave={() => {
        if (lingering && editing === null && !remove.open) close()
      }}
      label={t('wf.pick')}
      className={css.menu}
      trigger={
        renaming && !inRun && state.name !== null ? (
          <NameInput
            t={t}
            name={state.name}
            onCommit={(value) => wf.rename(state.name ?? '', value)}
            onDone={() => setRenaming(false)}
          />
        ) : (
          <button
            type="button"
            className={cx(css.switch, inRun && run.switchButton)}
            aria-expanded={open}
            aria-haspopup="dialog"
            data-testid={inRun ? 'wl-run-switcher' : 'wl-switcher'}
            onClick={() => {
              if (open) {
                close()
                return
              }
              setOpen(true)
              void wf.refreshCatalog()
              void props.runs.refresh()
            }}
            onDoubleClick={() => {
              if (inRun || state.name === null) return
              close()
              setRenaming(true)
            }}
          >
            {props.run !== undefined ? (
              props.run.trigger(open)
            ) : (
              <>
                <span className={css.name}>
                  <SwapText text={state.name ?? t('wf.pick')} />
                </span>
                <span className={css.chev} data-glide="">
                  <Icon name="chevronDown" size={14} />
                </span>
              </>
            )}
          </button>
        )
      }
    >
      <div className={css.search}>
        <Icon name="search" size={14} />
        <input
          className={css.searchInput}
          value={query}
          placeholder={t('wf.search')}
          aria-label={t('wf.search')}
          data-testid="wl-search"
          // biome-ignore lint/a11y/noAutofocus: 打开下拉就是为了找一张
          autoFocus
          onChange={(event) => {
            setQuery(event.currentTarget.value)
            setRunsPage(SWITCHER_PAGE)
            setWfPage(SWITCHER_PAGE)
          }}
        />
      </div>
      {/* 实例与工作流共用一个滚动区：直接子项是平铺的（选中底块、滑动、依次浮出都按直接子项算）。 */}
      <div className={cx(css.scroll, ui.scrollFade)}>
        <div ref={flip} className={cx(css.listBody, ui.stagger)} data-testid="wl-switch-list">
          <ListThumb layout={thumbLayout} carry="switcher" />
          {grouped && shownRuns.length > 0 && (
            <p className={cx(ui.menuTitle, css.groupTitle)} data-testid="wl-run-head">
              {t('run.thisSession')}
              <span className={css.groupCount}>{matchedRuns.length}</span>
            </p>
          )}
          {shownRuns.map((item) => (
            <RunMenuRow
              key={item.id}
              t={t}
              item={item}
              active={item.id === activeRun}
              current={item.id === props.runs.current}
              needle={needle}
              onOpen={(event) => {
                choose(event)
                props.onOpenRun(item.id)
              }}
              onBind={() => void props.runs.bind(item.id)}
            />
          ))}
          {moreRuns > 0 && (
            <button
              type="button"
              className={cx(ui.menuItem, css.more)}
              data-testid="wl-run-more-page"
              onClick={() => setRunsPage((n) => n + SWITCHER_PAGE)}
            >
              <span className={css.moreText}>
                {t('hub.showMore')
                  .replace('{n}', String(Math.min(SWITCHER_PAGE, moreRuns)))
                  .replace('{left}', String(moreRuns))}
              </span>
            </button>
          )}
          {foldable && (
            <RunsMore
              t={t}
              hidden={hiddenRuns}
              expanded={runsExpanded}
              onToggle={() => {
                setRunsExpanded(!runsExpanded)
                setRunsPage(SWITCHER_PAGE)
              }}
            />
          )}
          {grouped && filtered.length > 0 && (
            <p className={cx(ui.menuTitle, css.groupTitle)} data-testid="wl-wf-head">
              {t('run.workflows')}
              <span className={css.groupCount}>{filtered.length}</span>
            </p>
          )}
          {filtered.length === 0 && shownRuns.length === 0 && (workflows.length > 0 || grouped) && (
            <p className={css.emptyLine}>{t('wf.none')}</p>
          )}
          {shownWorkflows.map(({ key, entry }) => (
            <WorkflowRow
              key={key}
              t={t}
              entry={entry}
              active={entry.name === current}
              editing={editing === entry.name}
              needle={needle}
              busy={remove.open && doomed === entry.name}
              deleteRef={doomed === entry.name ? remove.anchorRef : undefined}
              onOpen={(event) => {
                choose(event)
                if (entry.name !== current) props.onOpenWorkflow(entry.name)
              }}
              onEdit={() => {
                if (remove.open) remove.hide()
                setEditing(entry.name)
              }}
              onRename={async (value) => {
                // 先记下再等：目录一更新这一行就要拿新名字渲染，那时键已经得是旧的。
                const claimed = claimRowKey(
                  rowKeys.current,
                  workflows.map((w) => w.name),
                  entry.name,
                  value,
                )
                const ok = await wf.rename(entry.name, value)
                if (!ok && claimed) forgetRowKey(rowKeys.current, value)
                if (ok) setEditing(null)
                return ok
              }}
              onCancelEdit={() => setEditing(null)}
              onDelete={() => {
                if (remove.open && doomed === entry.name) {
                  remove.hide()
                  return
                }
                setDoomed(entry.name)
                remove.show()
              }}
            />
          ))}
          {moreWorkflows > 0 && (
            <button
              type="button"
              className={cx(ui.menuItem, css.more)}
              data-testid="wl-wf-more-page"
              onClick={() => setWfPage((n) => n + SWITCHER_PAGE)}
            >
              <span className={css.moreText}>
                {t('hub.showMore')
                  .replace('{n}', String(Math.min(SWITCHER_PAGE, moreWorkflows)))
                  .replace('{left}', String(moreWorkflows))}
              </span>
            </button>
          )}
          {wfFoldable && (
            <RunsMore
              t={t}
              hidden={hiddenWorkflows}
              expanded={workflowsExpanded}
              onToggle={() => {
                setWorkflowsExpanded(!workflowsExpanded)
                setWfPage(SWITCHER_PAGE)
              }}
              testId="wl-wf-more"
            />
          )}
        </div>
      </div>
      {doomedEntry !== undefined &&
        remove.render({
          t,
          title: t('wf.deleteTitle').replace('{name}', doomedEntry.name),
          desc: deleteDesc(t, doomedEntry, doomedEntry.name === current),
          confirmText: t('common.delete'),
          testId: 'wl-delete-confirm',
          onConfirm: () => void wf.remove(doomedEntry.name),
        })}

      <div className={ui.menuSep} />
      {(inRun || state.name !== null) && (
        <button
          type="button"
          className={ui.menuItem}
          data-testid="wl-reload"
          onClick={(event) => {
            choose(event)
            if (inRun) props.onReloadRun()
            else wf.reload()
            setReloaded(true)
            window.clearTimeout(reloadedTimer.current)
            reloadedTimer.current = window.setTimeout(() => setReloaded(false), 1400)
          }}
        >
          <SwapIcon name={reloaded ? 'check' : 'reload'} size={15} />
          <span className={ui.menuLabel}>
            <SwapText
              text={reloaded ? t('wf.reloaded') : t('wf.reload')}
              reserve={[t('wf.reloaded'), t('wf.reload')]}
            />
          </span>
        </button>
      )}
      <button
        type="button"
        className={ui.menuItem}
        data-testid="wl-new"
        onClick={(event) => {
          choose(event)
          props.onNewWorkflow()
        }}
      >
        <Icon name="plus" size={15} />
        <span className={ui.menuLabel}>{t('wf.new')}</span>
      </button>
    </Popover>
  )
}

/** 某一组尾巴上的折叠行：折叠时「显示全部 N 个」，展开后「收起」；箭头转个向（只动 transform）。 */
function RunsMore(props: {
  t: T
  hidden: number
  expanded: boolean
  onToggle(): void
  /** 验收脚本认这一行用的标识（实例组与工作流组各一个）。 */
  testId?: string
}): React.JSX.Element {
  const { t } = props
  return (
    <button
      type="button"
      className={cx(ui.menuItem, css.more)}
      aria-expanded={props.expanded}
      data-testid={props.testId ?? 'wl-run-more'}
      onClick={props.onToggle}
    >
      <span className={css.moreText}>
        {props.expanded ? t('run.showLess') : t('run.showAll').replace('{n}', String(props.hidden))}
      </span>
      <span className={css.moreChev} data-open={props.expanded}>
        <Icon name="chevronDown" size={13} />
      </span>
    </button>
  )
}

/** 顶栏上就地改正开着的这张的名字：回车或点开确认，Esc 取消。 */
function NameInput(props: {
  t: T
  name: string
  onCommit(value: string): Promise<boolean>
  onDone(): void
}): React.JSX.Element {
  const ref = useRef<HTMLInputElement>(null)
  const lineRef = useLineExit()
  /** Esc 之后输入框被卸掉时可能还会补一个 blur：那一下不算提交。 */
  const cancelled = useRef(false)

  useEffect(() => {
    ref.current?.select()
  }, [])

  const commit = (value: string): void => {
    if (cancelled.current) return
    void props.onCommit(value).then((ok) => {
      if (ok) props.onDone()
      else ref.current?.focus()
    })
  }

  const cancel = (): void => {
    cancelled.current = true
    props.onDone()
  }

  return (
    <span className={cx(ui.editRow, css.renameField)}>
      <span ref={lineRef} className={ui.lineField}>
        <input
          ref={ref}
          className={cx(ui.lineInput, css.rename)}
          defaultValue={props.name}
          aria-label={props.t('wf.rename')}
          data-testid="wl-rename"
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.nativeEvent.isComposing)
              commit(event.currentTarget.value)
            if (event.key === 'Escape') {
              event.stopPropagation()
              cancel()
            }
          }}
          onBlur={(event) => commit(event.currentTarget.value)}
        />
      </span>
      <EditActions
        t={props.t}
        onConfirm={() => commit(ref.current?.value ?? '')}
        onCancel={cancel}
      />
    </span>
  )
}
