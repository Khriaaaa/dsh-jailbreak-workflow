/**
 * dsh-jailbreak-workflow — 工作流中心「工作流」页左边的列表：选一张、就地改名、删除（确认卡挂在那一行上）。
 *
 * 改名、删除走编辑页同一套（`Workflow.rename / remove`）：正开着的那张会先把改动写下去 / 停掉排着的保存，
 * 编辑页跟着换名字或空出来；版本目录由主机跟着搬走或删掉。
 *
 * @module @minglink/dsh-jailbreak-workflow/client/ui/HubWorkflowList
 */

import { useEffect, useMemo, useRef, useState } from 'react'
import type { WorkflowEntry } from '../../shared/types.ts'
import type { T } from '../i18n.ts'
import { claimRowKey, forgetRowKey, resolveRowKeys } from '../model/rowKeys.ts'
import { useConfirm } from './Confirm.tsx'
import { HubWorkflowRow } from './HubWorkflowRow.tsx'
import hub from './hub.module.css'
import { ListThumb, useFlip } from './motion.tsx'
import { cx } from './primitives.tsx'
import ui from './ui.module.css'
import { deleteDesc } from './WorkflowRow.tsx'

/** 单页默认挂载条目数：上百上千张工作流时按需增量展开，避免单次挂载上千行 DOM。 */
const PAGE_SIZE = 80

export function HubWorkflowList(props: {
  t: T
  /** 外面那一栏另有边线时换掉列表自己的样子（见 hub.sideList）。 */
  className?: string
  workflows: readonly WorkflowEntry[]
  selected: string
  /** 编辑页正开着的那张。 */
  current: string | null
  onPick(name: string): void
  /** 回 `false` = 没改成（名字不行或主机拒了，已经提示过）。 */
  rename(from: string, to: string): Promise<boolean>
  remove(name: string): Promise<boolean>
}): React.JSX.Element {
  const { t, workflows } = props
  /** 正在改名的那一行。 */
  const [editing, setEditing] = useState<string | null>(null)
  /** 删除确认卡指着哪一行。 */
  const [doomed, setDoomed] = useState<string | null>(null)
  const [limit, setLimit] = useState(PAGE_SIZE)
  const confirm = useConfirm<HTMLButtonElement>()
  /** 改过名的行沿用旧键（见 rowKeys.ts）：改完名字不闪、行顺着新排位滑过去。 */
  const rowKeys = useRef(new Map<string, string>())
  useEffect(() => {
    if (workflows.length <= PAGE_SIZE && limit !== PAGE_SIZE) setLimit(PAGE_SIZE)
  }, [workflows.length, limit])
  const names = useMemo(() => workflows.map((entry) => entry.name), [workflows])
  const keys = resolveRowKeys(rowKeys.current, names)
  const visible =
    workflows.length <= limit
      ? workflows.map((entry, index) => ({ entry, key: keys[index] ?? entry.name }))
      : (() => {
          const items = workflows
            .slice(0, limit)
            .map((entry, index) => ({ entry, key: keys[index] ?? entry.name }))
          const selectedIndex = workflows.findIndex((entry) => entry.name === props.selected)
          if (selectedIndex >= limit) {
            const picked = workflows[selectedIndex]
            if (picked !== undefined) {
              items.push({ entry: picked, key: keys[selectedIndex] ?? picked.name })
            }
          }
          return items
        })()
  const remaining = Math.max(0, workflows.length - visible.length)
  const doomedEntry = workflows.find((entry) => entry.name === doomed)
  // 选中底块滑到选中那张；改名、删除之后留下的行滑到新位置，新冒出来的淡入。
  const listRef = useRef<HTMLElement>(null)
  const layout = `${props.selected}|${editing ?? ''}|${visible.map(({ entry }) => entry.name).join('\n')}`
  useFlip(listRef, layout, { enter: true })

  return (
    <nav ref={listRef} className={cx(hub.wfList, props.className)} aria-label={t('hub.wfPage')}>
      <ListThumb layout={layout} />
      {workflows.length === 0 && <p className={cx(hub.sideEmpty, ui.fade)}>{t('hub.wfNoMatch')}</p>}
      {visible.map(({ entry, key }) => (
        <HubWorkflowRow
          key={key}
          flipKey={key}
          t={t}
          entry={entry}
          selected={entry.name === props.selected}
          open={entry.name === props.current}
          editing={editing === entry.name}
          busy={confirm.open && doomed === entry.name}
          deleteRef={doomed === entry.name ? confirm.anchorRef : undefined}
          onPick={() => props.onPick(entry.name)}
          onEdit={() => {
            if (confirm.open) confirm.hide()
            setEditing(entry.name)
          }}
          onRename={async (value) => {
            const claimed = claimRowKey(rowKeys.current, names, entry.name, value)
            const ok = await props.rename(entry.name, value)
            if (!ok && claimed) forgetRowKey(rowKeys.current, value)
            if (ok) setEditing(null)
            return ok
          }}
          onCancelEdit={() => setEditing(null)}
          onDelete={() => {
            if (confirm.open && doomed === entry.name) {
              confirm.hide()
              return
            }
            setDoomed(entry.name)
            confirm.show()
          }}
        />
      ))}
      {remaining > 0 && (
        <button
          type="button"
          className={hub.moreBtn}
          data-testid="wl-hub-wf-more"
          onClick={() => setLimit((n) => n + PAGE_SIZE)}
        >
          {t('hub.showMore')
            .replace('{n}', String(Math.min(PAGE_SIZE, remaining)))
            .replace('{left}', String(remaining))}
        </button>
      )}
      {doomedEntry !== undefined &&
        confirm.render({
          t,
          title: t('wf.deleteTitle').replace('{name}', doomedEntry.name),
          desc: deleteDesc(t, doomedEntry, doomedEntry.name === props.current),
          confirmText: t('common.delete'),
          testId: 'wl-hub-wf-delete-confirm',
          onConfirm: () => void props.remove(doomedEntry.name),
        })}
    </nav>
  )
}
