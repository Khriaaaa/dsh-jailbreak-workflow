/**
 * dsh-jailbreak-workflow — 工作流中心「工作流」页：左边全部工作流，右边选中那张的版本（{@link VersionList}）。
 *
 * 哪张都能直接看、存、切版本，改名、删除也在左边那一行上（{@link HubWorkflowList}），
 * 不用先在编辑页打开它；要编辑就点「打开」。
 * 正在编辑的那张：动手前先把编辑页的改动写下去，切换之后编辑页按磁盘重新加载。
 *
 * 导入导出也在这一页：右栏换成导出（{@link HubExport}，标题栏「导出」）或导入（{@link HubImport}，
 * 左栏顶上「导入」，也可以直接把包拖到这一页上）。做完回到版本，顶上一句结果。
 *
 * @module @minglink/dsh-jailbreak-workflow/client/ui/HubWorkflows
 */

import { useCallback, useEffect, useState } from 'react'
import { normalizeName } from '../../shared/naming.ts'
import type { WorkflowEntry } from '../../shared/types.ts'
import type { UpdatesState } from '../app/useUpdates.ts'
import type { T } from '../i18n.ts'
import { matchesWords, searchWords } from '../model/search.ts'
import { shortTime } from '../model/time.ts'
import { errorMessage, type WorkflowRpc } from '../rpc.ts'
import { HubExport, type PackScope } from './HubExport.tsx'
import { HubImport } from './HubImport.tsx'
import { HubSearch } from './HubSearch.tsx'
import { HubWorkflowList } from './HubWorkflowList.tsx'
import hub from './hub.module.css'
import { Icon } from './Icon.tsx'
import { useResizeFlip } from './motion.tsx'
import { Callout } from './PackRow.tsx'
import css from './pack.module.css'
import { cx } from './primitives.tsx'
import { Skeleton } from './Skeleton.tsx'
import ui from './ui.module.css'
import { useFileDrop } from './useFileDrop.ts'
import { VersionList } from './VersionList.tsx'

/** 右栏现在是什么：版本（缺省）、导出选中那张、导入、官方工作流库同步。 */
type Pane = 'versions' | 'export' | 'import' | 'official'

export function HubWorkflows(props: {
  t: T
  rpc: WorkflowRpc
  updates?: UpdatesState
  /** 编辑页正开着的那张。 */
  current: string | null
  /** 看 skill 时站在哪个会话、哪个工作区（导入导出盘点 skill 用）。 */
  scope: PackScope
  flush(): Promise<boolean>
  /** 一进来就是导出 `current` 那张（画布顶栏的「导出」），不是版本。 */
  startExport?: boolean
  /** 正开着的那张切了版本：编辑页按磁盘重新加载。 */
  onReload(): void
  onOpen(name: string): void
  /** 改名、删除：走编辑页同一套（正开着的那张跟着变）。回 `false` = 没成，已经提示过。 */
  rename(from: string, to: string): Promise<boolean>
  remove(name: string): Promise<boolean>
  /** 版本数变了：外面的工作流目录跟上。 */
  onChanged(): void
}): React.JSX.Element {
  const { t, rpc, current, updates } = props
  const [workflows, setWorkflows] = useState<WorkflowEntry[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [picked, setPicked] = useState<string | null>(current)
  const [query, setQuery] = useState('')
  const [pane, setPane] = useState<Pane>(props.startExport === true ? 'export' : 'versions')
  /** 拖到页面上的包（交给导入页）。 */
  const [dropped, setDropped] = useState<File | null>(null)
  /** 导入导出做完的那句结果。 */
  const [notice, setNotice] = useState<string | null>(null)
  const [syncError, setSyncError] = useState<string | null>(null)

  const load = useCallback(async (): Promise<void> => {
    try {
      const list = await rpc.call('graph/list', {})
      setWorkflows([...list.workflows].sort((a, b) => b.updatedAt - a.updatedAt))
    } catch (caught) {
      setError(errorMessage(caught))
      setWorkflows([])
    }
  }, [rpc])
  useEffect(() => {
    void load()
  }, [load])

  const openImport = (file: File | null): void => {
    setNotice(null)
    setDropped(file)
    setPane('import')
  }

  // 把包拖到这一页上：直接进导入（宿主那层「拖动到此处即可添加」不弹，见 useFileDrop）。
  const dragging = useFileDrop(openImport)
  // 顶上的结果条收掉：条在原地淡出，下面的版本列表滑上来；新出现的从左边浮入。
  const detailRef = useResizeFlip({ exit: true, enter: true })

  if (workflows === null) {
    return <Skeleton label={t('hub.loading')} />
  }

  const importPane = (
    <HubImport
      t={t}
      rpc={rpc}
      scope={props.scope}
      file={dropped}
      over={dragging}
      taken={new Set(workflows.map((entry) => entry.name.toLowerCase()))}
      current={current}
      flush={props.flush}
      onBack={() => {
        setDropped(null)
        setPane('versions')
      }}
      onDone={(name, text, reload) => {
        setDropped(null)
        setPane('versions')
        setPicked(name)
        setNotice(text)
        if (reload) props.onReload()
        void load()
        props.onChanged()
      }}
    />
  )

  const openOfficial = (): void => {
    setNotice(null)
    setSyncError(null)
    setDropped(null)
    setPane('official')
    if (updates !== undefined && (updates.data === null || updates.data.packs.length === 0)) {
      void updates.check(true)
    }
  }

  const syncOfficialPack = async (name: string): Promise<void> => {
    if (updates === undefined) return
    setSyncError(null)
    setNotice(null)
    if (name === current) {
      const ok = await props.flush()
      if (!ok) return
    }
    try {
      const res = await updates.installPack(name)
      const msgKey = res.mode === 'merge' ? 'upd.doneUpdate' : 'upd.doneInstall'
      setNotice(t(msgKey).replace('{name}', res.name).replace('{v}', String(res.version)))
      setPicked(res.name)
      if (res.name === current) props.onReload()
      await load()
      props.onChanged()
    } catch (caught) {
      setSyncError(errorMessage(caught))
    }
  }

  const officialPane = updates !== undefined && (
    <div className={cx(hub.wfDetail, hub.pinned, hub.paneIn)} data-testid="wl-hub-official">
      <div className={hub.wfHead}>
        <div className={hub.wfHeadText}>
          <p className={hub.wfTitle}>{t('upd.officialTitle')}</p>
          <p className={hub.wfSub}>{t('upd.officialSub')}</p>
        </div>
        <button
          type="button"
          className={cx(ui.btn, ui.small)}
          disabled={updates.checking}
          onClick={() => void updates.check(true)}
        >
          <Icon name="reload" size={14} />
          {t(updates.checking ? 'upd.checking' : 'upd.checkNow')}
        </button>
      </div>
      {notice !== null && (
        <Callout
          tone="ok"
          testId="wl-official-notice"
          closeLabel={t('common.close')}
          onClose={() => setNotice(null)}
        >
          {notice}
        </Callout>
      )}
      {syncError !== null && (
        <Callout
          tone="error"
          testId="wl-official-error"
          closeLabel={t('common.close')}
          onClose={() => setSyncError(null)}
        >
          {syncError}
        </Callout>
      )}
      <div className={hub.box} style={{ overflow: 'auto', flex: '1 1 auto' }}>
        {updates.data === null || updates.data.packs.length === 0 ? (
          <div className={hub.item}>
            <span className={hub.itemIcon}>
              <Icon name="globe" size={16} />
            </span>
            <div className={hub.itemText}>
              <span className={hub.itemDesc}>
                {updates.checking ? t('upd.checking') : t('upd.emptyCatalog')}
              </span>
            </div>
          </div>
        ) : (
          updates.data.packs.map((pack) => {
            const busy = updates.installing === pack.name
            const disabled = updates.installing !== null
            const statusText =
              pack.status === 'up_to_date'
                ? t('upd.installed').replace('{v}', String(pack.version))
                : pack.status === 'update_available'
                  ? t('upd.localVer')
                      .replace('{local}', String(pack.localVersion ?? 0))
                      .replace('{remote}', String(pack.version))
                  : t('upd.notInstalled').replace('{v}', String(pack.version))
            return (
              <div key={pack.name} className={hub.item}>
                <span className={hub.itemIcon}>
                  <Icon name={pack.status === 'up_to_date' ? 'check' : 'download'} size={16} />
                </span>
                <div className={hub.itemText}>
                  <span className={hub.itemTitle}>
                    {pack.name}{' '}
                    <span className={hub.tag} style={{ marginLeft: '6px' }}>
                      {statusText}
                    </span>
                  </span>
                  <span className={hub.itemDesc}>
                    {pack.note ? `${pack.note} · ` : ''}
                    {t('ver.steps').replace('{n}', String(pack.nodeCount))} · {pack.edgeCount} edges
                  </span>
                </div>
                <div className={hub.itemEnd}>
                  {pack.status === 'up_to_date' ? (
                    <button
                      type="button"
                      className={cx(ui.btn, ui.small)}
                      onClick={() => props.onOpen(pack.name)}
                    >
                      <Icon name="external" size={13} />
                      {t('hub.wfOpen')}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className={cx(
                        ui.btn,
                        ui.small,
                        pack.status === 'update_available' ? ui.primary : ui.soft,
                      )}
                      disabled={disabled}
                      data-testid={`wl-official-sync-${pack.name}`}
                      onClick={() => void syncOfficialPack(pack.name)}
                    >
                      <Icon name="download" size={13} />
                      {busy
                        ? t('upd.syncing')
                        : pack.status === 'update_available'
                          ? t('upd.update').replace('{v}', String(pack.version))
                          : t('upd.install')}
                    </button>
                  )}
                </div>
              </div>
            )
          })
        )}
      </div>
    </div>
  )

  if (workflows.length === 0) {
    if (pane === 'import') {
      return (
        <div className={cx(hub.wfPage, dragging && css.dropping)} data-wl-file-drop="">
          <div className={hub.side} />
          {importPane}
        </div>
      )
    }
    if (pane === 'official' && officialPane) {
      return (
        <div className={cx(hub.wfPage, dragging && css.dropping)} data-wl-file-drop="">
          <div className={hub.side} />
          {officialPane}
        </div>
      )
    }
    return (
      <div className={cx(hub.empty, dragging && css.dropping)} data-wl-file-drop="">
        <span className={hub.emptyIcon}>
          <Icon name="folder" size={20} />
        </span>
        <p className={hub.emptyTitle}>{error ?? t('hub.wfEmpty')}</p>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            type="button"
            className={cx(ui.btn, ui.small, ui.soft)}
            data-tip={t('pack.importTip')}
            data-testid="wl-hub-wf-import"
            onClick={() => openImport(null)}
          >
            <Icon name="upload" size={14} />
            {t('pack.import')}
          </button>
          {updates !== undefined && (
            <button
              type="button"
              className={cx(ui.btn, ui.small, ui.primary)}
              data-tip={t('upd.officialTip')}
              data-testid="wl-hub-wf-official"
              onClick={openOfficial}
            >
              <Icon name="globe" size={14} />
              {t('upd.officialBtn')}
            </button>
          )}
        </div>
      </div>
    )
  }

  const words = searchWords(query)
  const visible = workflows.filter((entry) => matchesWords(words, [entry.name]))
  const selected = visible.find((entry) => entry.name === picked) ?? visible[0]
  // 画布上正开着的还没落盘（没在列表里）：不拿别的一张顶替去导出，停在版本。
  const shown = pane === 'export' && selected?.name !== picked ? 'versions' : pane
  const editing = selected?.name === current
  return (
    <div className={cx(hub.wfPage, dragging && css.dropping)} data-wl-file-drop="">
      <div className={hub.side}>
        <HubSearch
          t={t}
          value={query}
          placeholder={t('hub.wfSearch')}
          testId="wl-hub-wf-search"
          onChange={setQuery}
        >
          {updates !== undefined && (
            <button
              type="button"
              className={cx(ui.btn, ui.icon, ui.small)}
              aria-pressed={pane === 'official'}
              aria-label={t('upd.officialBtn')}
              data-tip={
                updates.updatablePackCount > 0
                  ? `${t('upd.officialTip')} · ${t('upd.packsAvailable').replace('{n}', String(updates.updatablePackCount))}`
                  : t('upd.officialTip')
              }
              data-testid="wl-hub-wf-official"
              onClick={openOfficial}
            >
              <Icon name="globe" size={15} />
            </button>
          )}
          <button
            type="button"
            className={cx(ui.btn, ui.icon, ui.small)}
            aria-pressed={pane === 'import'}
            aria-label={t('pack.import')}
            data-tip={t('pack.importTip')}
            data-testid="wl-hub-wf-import"
            onClick={() => openImport(null)}
          >
            <Icon name="upload" size={15} />
          </button>
        </HubSearch>
        <HubWorkflowList
          t={t}
          className={hub.sideList}
          workflows={visible}
          selected={selected?.name ?? ''}
          current={current}
          onPick={(name) => {
            setPicked(name)
            setNotice(null)
            setDropped(null)
            setPane('versions')
          }}
          rename={async (from, to) => {
            const ok = await props.rename(from, to)
            if (!ok) return false
            // 主机按同一套规矩收拾名字：选中的跟着换成新名字。
            if (from === selected?.name) setPicked(normalizeName(to.trim()) || from)
            await load()
            return true
          }}
          remove={async (name) => {
            // 删的是正看着的那张：选中挪到它下面一张（最后一张就挪到上面）。
            const index = visible.findIndex((entry) => entry.name === name)
            const next = visible[index + 1] ?? visible[index - 1]
            const ok = await props.remove(name)
            if (ok && name === selected?.name) setPicked(next?.name ?? null)
            await load()
            return ok
          }}
        />
      </div>
      {shown === 'import' ? (
        importPane
      ) : shown === 'official' && officialPane ? (
        officialPane
      ) : selected === undefined ? (
        <div className={hub.empty}>
          <span className={hub.emptyIcon}>
            <Icon name="search" size={20} />
          </span>
          <p className={hub.emptyTitle}>{t('hub.wfNoMatch')}</p>
          <button
            type="button"
            className={cx(ui.btn, ui.small, ui.soft)}
            onClick={() => setQuery('')}
          >
            {t('hub.clearSearch')}
          </button>
        </div>
      ) : shown === 'export' ? (
        <HubExport
          key={selected.name}
          t={t}
          rpc={rpc}
          name={selected.name}
          scope={props.scope}
          onBack={() => setPane('versions')}
          onDone={(text) => {
            setNotice(text)
            setPane('versions')
          }}
        />
      ) : (
        /* 换了一张就换一整块：标题、版本列表重新入场。 */
        /* 标题、存版本那一栏钉在上面，版本多了只在版本框里滚（见 VersionList）。 */
        <div
          key={selected.name}
          ref={detailRef}
          className={cx(hub.wfDetail, hub.pinned, hub.paneIn)}
        >
          <div className={hub.wfHead}>
            <div className={hub.wfHeadText}>
              <p className={hub.wfTitle}>{selected.name}</p>
              <p className={hub.wfSub}>
                {t('ver.steps').replace('{n}', String(selected.nodeCount))} ·{' '}
                {shortTime(selected.updatedAt)}
              </p>
            </div>
            <button
              type="button"
              className={cx(ui.btn, ui.small)}
              data-tip={t('pack.exportTip')}
              data-testid="wl-hub-wf-export"
              onClick={() => {
                setNotice(null)
                setPane('export')
              }}
            >
              <Icon name="download" size={14} />
              {t('pack.export')}
            </button>
            {editing ? (
              <span className={hub.tag}>{t('hub.wfEditing')}</span>
            ) : (
              <button
                type="button"
                className={cx(ui.btn, ui.small, ui.soft)}
                data-tip={t('hub.wfOpenTip')}
                data-testid="wl-hub-wf-open"
                onClick={() => props.onOpen(selected.name)}
              >
                <Icon name="external" size={14} />
                {t('hub.wfOpen')}
              </button>
            )}
          </div>
          {notice !== null && (
            <Callout
              tone="ok"
              testId="wl-pack-notice"
              closeLabel={t('common.close')}
              onClose={() => setNotice(null)}
            >
              {notice}
            </Callout>
          )}
          <VersionList
            key={selected.name}
            t={t}
            rpc={rpc}
            name={selected.name}
            {...(editing ? { before: props.flush } : {})}
            onRestored={() => {
              if (editing) props.onReload()
              void load()
            }}
            onChanged={() => {
              void load()
              props.onChanged()
            }}
          />
        </div>
      )}
    </div>
  )
}
