/**
 * dsh-jailbreak-workflow — 「工作流中心 · 存储」：数据目录的统计与清理。
 *
 * 统计数据目录里的几样东西：工作流、我的步骤、记忆库（连同记忆的版本）、实例记录（`runs/` 下的图快照与回答）、
 * 旧版本遗留的任务描述（`.dispatch/`：早先编译时写在这里，现在任务描述放在各实例目录的 `tasks/` 里，
 * 不再有人写它、也不再有人读它）。
 *
 * 三样能清的东西：旧版遗留文件（随时可删）、已结束的实例记录（完成 / 已取消；只删索引条目与快照，
 * 工作区里的状态文件不动）、各实例存下的产出旧版（`runs/<实例>/history/`，现在的文件不动）。
 *
 * @module @minglink/dsh-jailbreak-workflow/host/runs/storage
 */

import type { Dirent } from 'node:fs'
import { readdir, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { MEMORY_VERSIONS_DIR, VERSIONS_DIR } from '../../shared/limits.ts'
import type { StorageStats } from '../../shared/wire.ts'
import { removeTree } from '../store/atomic.ts'
import { IO_CONCURRENCY, mapLimit } from '../store/concurrency.ts'
import { dispatchRoot, memoriesDir, templatesDir, workflowsDir } from '../store/paths.ts'
import { HISTORY_DIR } from './history.ts'
import type { RunService } from './service.ts'
import { RUNS_DIR } from './store.ts'

export type StorageAction = 'stats' | 'clearDispatch' | 'clearFinished' | 'clearHistory'

/** 遍历目录树计算文件数与总字节数：用有界工作池避免深树或上千实例打满文件句柄。 */
async function treeSize(root: string): Promise<{ files: number; bytes: number }> {
  const queue: string[] = [root]
  let files = 0
  let bytes = 0
  while (queue.length > 0) {
    const batch = queue.splice(0, IO_CONCURRENCY)
    const listings = await mapLimit(batch, IO_CONCURRENCY, async (dir) => {
      try {
        return { dir, entries: await readdir(dir, { withFileTypes: true }) }
      } catch {
        return { dir, entries: [] as Dirent[] }
      }
    })
    const filePaths: string[] = []
    for (const { dir, entries } of listings) {
      for (const entry of entries) {
        const full = join(dir, entry.name)
        if (entry.isDirectory()) queue.push(full)
        else if (entry.isFile()) filePaths.push(full)
      }
    }
    if (filePaths.length > 0) {
      const sizes = await mapLimit(filePaths, IO_CONCURRENCY, (full) =>
        stat(full).then(
          (info) => info.size,
          () => 0,
        ),
      )
      files += filePaths.length
      for (const size of sizes) bytes += size
    }
  }
  return { files, bytes }
}

/** 单遍扫描 `runs/`：同时统计全部快照字节数与 `runs/<id>/history/` 字节数，不再双遍遍历。 */
async function runsTreeSize(
  runsRoot: string,
): Promise<{ totalBytes: number; historyBytes: number }> {
  const queue: { dir: string; depth: number; inHistory: boolean }[] = [
    { dir: runsRoot, depth: 0, inHistory: false },
  ]
  let totalBytes = 0
  let historyBytes = 0
  while (queue.length > 0) {
    const batch = queue.splice(0, IO_CONCURRENCY)
    const listings = await mapLimit(batch, IO_CONCURRENCY, async (item) => {
      try {
        return { ...item, entries: await readdir(item.dir, { withFileTypes: true }) }
      } catch {
        return { ...item, entries: [] as Dirent[] }
      }
    })
    const fileItems: { full: string; inHistory: boolean }[] = []
    for (const { dir, depth, inHistory, entries } of listings) {
      for (const entry of entries) {
        const full = join(dir, entry.name)
        if (entry.isDirectory()) {
          queue.push({
            dir: full,
            depth: depth + 1,
            inHistory: inHistory || (depth === 1 && entry.name === HISTORY_DIR),
          })
        } else if (entry.isFile()) {
          fileItems.push({ full, inHistory })
        }
      }
    }
    if (fileItems.length > 0) {
      const sizes = await mapLimit(fileItems, IO_CONCURRENCY, ({ full }) =>
        stat(full).then(
          (info) => info.size,
          () => 0,
        ),
      )
      for (let index = 0; index < sizes.length; index += 1) {
        const size = sizes[index] ?? 0
        totalBytes += size
        if (fileItems[index]?.inHistory === true) historyBytes += size
      }
    }
  }
  return { totalBytes, historyBytes }
}

/** 记忆库里有几条（数元数据文件）。 */
async function memoryCount(dir: string): Promise<number> {
  const names = await readdir(dir).catch(() => [] as string[])
  return names.filter((name) => name.endsWith('.json')).length
}

export async function storageAction(
  runs: RunService,
  dataDir: string,
  action: StorageAction,
): Promise<StorageStats> {
  let cleared: number | undefined
  if (action === 'clearDispatch') {
    cleared = (await treeSize(dispatchRoot(dataDir))).files
    await removeTree(dispatchRoot(dataDir))
  }
  let all = await runs.list(undefined, true)
  if (action === 'clearFinished') {
    const finished = all.filter((item) => item.status === 'done' || item.status === 'cancelled')
    cleared = await runs.removeMany(
      finished.map((item) => item.id),
      false,
    )
    const gone = new Set(finished.map((item) => item.id))
    all = all.filter((item) => !gone.has(item.id))
  }
  if (action === 'clearHistory') {
    const runIds = await readdir(join(dataDir, RUNS_DIR)).catch(() => [] as string[])
    const counts = await mapLimit(runIds, IO_CONCURRENCY, async (id) => {
      const dir = join(dataDir, RUNS_DIR, id, HISTORY_DIR)
      const count = (await treeSize(dir)).files
      if (count > 0) await runs.history.clear(id)
      else await removeTree(dir)
      return count
    })
    cleared = counts.reduce((sum, count) => sum + count, 0)
  }
  const [workflows, templates, versions, memoryTree, memoryVersions, memories, runBytes, dispatch] =
    await Promise.all([
      treeSize(workflowsDir(dataDir)),
      treeSize(templatesDir(dataDir)),
      treeSize(join(dataDir, VERSIONS_DIR)),
      treeSize(memoriesDir(dataDir)),
      treeSize(join(dataDir, MEMORY_VERSIONS_DIR)),
      memoryCount(memoriesDir(dataDir)),
      runsTreeSize(join(dataDir, RUNS_DIR)),
      treeSize(dispatchRoot(dataDir)),
    ])
  return {
    dataDir,
    workflows: workflows.files,
    workflowBytes: workflows.bytes,
    templates: templates.files,
    templateBytes: templates.bytes,
    versions: versions.files,
    versionBytes: versions.bytes,
    memories,
    memoryBytes: memoryTree.bytes + memoryVersions.bytes,
    instances: all.length,
    finished: all.filter((item) => item.status === 'done' || item.status === 'cancelled').length,
    instanceBytes: runBytes.totalBytes,
    historyBytes: runBytes.historyBytes,
    dispatchFiles: dispatch.files,
    dispatchBytes: dispatch.bytes,
    ...(cleared === undefined ? {} : { cleared }),
  }
}
