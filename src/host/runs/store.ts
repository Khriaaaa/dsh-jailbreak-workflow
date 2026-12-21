/**
 * dsh-jailbreak-workflow — 工作流实例：落盘位置与实例索引。
 *
 * 落盘位置：
 * - `<dataDir>/instances.json`：实例索引，全局一份，**只有插件写**（跨进程写锁 + 原子写）；
 * - `<dataDir>/runs/<实例 id>/graph.json`：建实例那一刻的图快照，建立后只读；
 * - **实例目录** `<工作区>/.jailbreak-workflow/runs/<实例 id>/`（拿不到工作区时退到 `<dataDir>/runs/<实例 id>/`）：
 *   `state.yaml` 状态（插件写：模型经 `state` 动作、用户经画布）、`tasks/` 各步骤的任务描述、
 *   `out/` 默认的产出根目录。早先的实例状态文件在 `runs/<实例 id>.yaml`，索引里记着绝对路径，照旧能读。
 *
 * 状态不进索引：进度的事实源只有状态文件，索引只记"在哪、属于谁"。
 *
 * @module @minglink/dsh-jailbreak-workflow/host/runs/store
 */

import { randomBytes } from 'node:crypto'
import { mkdir, stat } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import type { InstanceRecord } from '../../shared/runState.ts'
import { EXECUTION_MODES } from '../../shared/types.ts'
import { ensureDir, readFileText, renamePath, writeFileAtomic } from '../store/atomic.ts'
import { isStatStable, sha256Text } from '../store/concurrency.ts'
import { acquireLock } from '../store/ownership.ts'

export const INSTANCES_FILE = 'instances.json'
export const RUNS_DIR = 'runs'
/** 工作区里放实例目录的地方（隐藏目录，里面放一个忽略一切的 `.gitignore`）。 */
export const WORKSPACE_RUNS_DIR = join('.jailbreak-workflow', 'runs')
/** 实例目录里放任务描述的子目录。 */
export const TASKS_DIR = 'tasks'

/** 工作区里 `.jailbreak-workflow/` 放一个忽略一切的 `.gitignore`（状态、任务描述、默认产出都不进版本库）。 */
export async function ensureWorkspaceIgnore(cwd: string): Promise<void> {
  const file = join(cwd, WORKSPACE_RUNS_DIR, '..', '.gitignore')
  if ((await readFileText(file)) !== null) return
  await ensureDir(dirname(file))
  await writeFileAtomic(file, '*\n')
}

export function instancesFile(dataDir: string): string {
  return join(dataDir, INSTANCES_FILE)
}

export function runDir(dataDir: string, id: string): string {
  return join(dataDir, RUNS_DIR, id)
}

export function snapshotFile(dataDir: string, id: string): string {
  return join(runDir(dataDir, id), 'graph.json')
}

/** 用户执行前对输入节点的回答（输入 id → 回答），和图快照放在一起。 */
export function answersFile(dataDir: string, id: string): string {
  return join(runDir(dataDir, id), 'inputs.json')
}

/** 实例目录：有工作区就放工作区（沙箱 `workspace-write` 档能写，执行者也找得到），否则退回数据目录。 */
export function instanceDir(dataDir: string, id: string, cwd: string | undefined): string {
  return cwd === undefined ? runDir(dataDir, id) : join(cwd, WORKSPACE_RUNS_DIR, id)
}

/** 状态文件：实例目录里的 `state.yaml`。 */
export function statePathFor(dataDir: string, id: string, cwd: string | undefined): string {
  return join(instanceDir(dataDir, id, cwd), 'state.yaml')
}

/** 实例 id：`<YYYYMMDD>-<HHmmss>-<4 位十六进制>`，按时间天然有序、能当文件名。 */
export function newInstanceId(date: Date = new Date()): string {
  const pad = (n: number): string => String(n).padStart(2, '0')
  const day = `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}`
  const time = `${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`
  return `${day}-${time}-${randomBytes(2).toString('hex')}`
}

/** 由文件系统独占新目录，同一秒内多个客户端碰巧生成相同 id 时重新抽取。 */
export async function reserveInstance(dataDir: string): Promise<string> {
  await ensureDir(join(dataDir, RUNS_DIR))
  for (let attempt = 0; attempt < 16; attempt++) {
    const id = newInstanceId()
    try {
      await mkdir(runDir(dataDir, id), { mode: 0o700 })
      return id
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e
    }
  }
  throw new Error('暂时无法分配新的工作流实例。')
}

/** 实例 id 的形状（RPC / 工具入参先过这一道，再拿去拼路径）。 */
export function isInstanceId(value: unknown): value is string {
  return typeof value === 'string' && /^\d{8}-\d{6}-[0-9a-f]{4}$/u.test(value)
}

export interface InstanceIndex {
  version: 1
  instances: InstanceRecord[]
  /** 会话 id → 它的当前实例 id。 */
  current: Record<string, string>
}

function emptyIndex(): InstanceIndex {
  return { version: 1, instances: [], current: {} }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** 读一条记录；形状不对的丢掉（索引只有插件写，坏条目只可能来自手改）。 */
function readRecord(raw: unknown): InstanceRecord | null {
  if (!isRecord(raw)) return null
  const { id, workflow, planId, statePath, createdAt } = raw
  const mode = EXECUTION_MODES.find((candidate) => candidate === raw.mode)
  if (
    !isInstanceId(id) ||
    typeof workflow !== 'string' ||
    typeof planId !== 'string' ||
    (statePath !== undefined && typeof statePath !== 'string') ||
    typeof createdAt !== 'number' ||
    mode === undefined
  ) {
    return null
  }
  return {
    id,
    workflow,
    planId,
    mode,
    ...(typeof raw.goal === 'string' ? { goal: raw.goal } : {}),
    ...(typeof raw.cwd === 'string' ? { cwd: raw.cwd } : {}),
    ...(typeof statePath === 'string' ? { statePath } : {}),
    ...(typeof raw.session === 'string' ? { session: raw.session } : {}),
    createdAt,
    ...(typeof raw.pendingNotice === 'string' ? { pendingNotice: raw.pendingNotice } : {}),
  }
}

function parseIndex(text: string): InstanceIndex | null {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return null
  }
  if (!isRecord(raw) || !Array.isArray(raw.instances)) return null
  const instances = raw.instances
    .map(readRecord)
    .filter((record): record is InstanceRecord => record !== null)
  const ids = new Set(instances.map((record) => record.id))
  const current: Record<string, string> = {}
  if (isRecord(raw.current)) {
    for (const [session, id] of Object.entries(raw.current)) {
      if (typeof id === 'string' && ids.has(id)) current[session] = id
    }
  }
  return { version: 1, instances, current }
}

function cloneIndex(index: InstanceIndex): InstanceIndex {
  return {
    version: 1,
    instances: index.instances.map((record) => ({ ...record })),
    current: { ...index.current },
  }
}

function indexMap(index: InstanceIndex): ReadonlyMap<string, InstanceRecord> {
  return new Map(index.instances.map((record) => [record.id, record]))
}

export interface InstanceSnapshot {
  readonly index: Readonly<InstanceIndex>
  readonly byId: ReadonlyMap<string, InstanceRecord>
}

interface CachedIndex {
  file: string
  mtimeMs: number
  size: number
  hash: string
  index: InstanceIndex
  byId: ReadonlyMap<string, InstanceRecord>
}

/**
 * 实例索引的读写。写一律走 {@link update}：进程内排队、跨进程互斥（读 → 改 → 原子写），
 * 不会有两次修改互相覆盖。
 */
export class InstanceStore {
  private chain: Promise<unknown> = Promise.resolve()
  private readonly dataDir: () => string
  private cache: CachedIndex | null = null

  constructor(dataDir: () => string) {
    this.dataDir = dataDir
  }

  get file(): string {
    return instancesFile(this.dataDir())
  }

  /** 只读视图（零拷贝 + O(1) 按 id 查找），供不改索引的读路径复用。 */
  async readSnapshot(): Promise<InstanceSnapshot> {
    const file = this.file
    const info = await stat(file).catch(() => null)
    if (info === null || !info.isFile()) {
      this.cache = null
      const index = emptyIndex()
      return { index, byId: new Map() }
    }
    if (
      this.cache !== null &&
      this.cache.file === file &&
      this.cache.mtimeMs === info.mtimeMs &&
      this.cache.size === info.size &&
      isStatStable(info.mtimeMs)
    ) {
      return { index: this.cache.index, byId: this.cache.byId }
    }
    const text = await readFileText(file)
    if (text === null) {
      this.cache = null
      const index = emptyIndex()
      return { index, byId: new Map() }
    }
    const hash = sha256Text(text)
    if (this.cache !== null && this.cache.file === file && this.cache.hash === hash) {
      this.cache.mtimeMs = info.mtimeMs
      this.cache.size = info.size
      return { index: this.cache.index, byId: this.cache.byId }
    }
    const index = parseIndex(text)
    if (index !== null) {
      const byId = indexMap(index)
      this.cache = { file, mtimeMs: info.mtimeMs, size: info.size, hash, index, byId }
      return { index, byId }
    }
    this.cache = null
    await renamePath(file, `${file}.broken-${Date.now()}`).catch(() => {})
    const empty = emptyIndex()
    return { index: empty, byId: new Map() }
  }

  /** 读索引。文件不在 = 空；解析不了就把它挪到一边（`instances.json.broken-<时间>`）再当空的。 */
  async read(): Promise<InstanceIndex> {
    const snapshot = await this.readSnapshot()
    return cloneIndex(snapshot.index)
  }

  /** 在写锁里读 → 改 → 写回。`change` 返回 `false` 表示没改，不写盘。 */
  update<T>(change: (index: InstanceIndex) => T | Promise<T>): Promise<T> {
    const run = this.chain.then(async () => {
      const file = this.file
      await ensureDir(dirname(file))
      const release = await acquireLock(dirname(file), 'instances')
      try {
        const index = await this.read()
        const before = `${JSON.stringify(index, null, 2)}\n`
        const result = await change(index)
        const after = `${JSON.stringify(index, null, 2)}\n`
        if (after !== before) {
          await writeFileAtomic(file, after)
          const info = await stat(file).catch(() => null)
          const stored = cloneIndex(index)
          this.cache =
            info === null
              ? null
              : {
                  file,
                  mtimeMs: info.mtimeMs,
                  size: info.size,
                  hash: sha256Text(after),
                  index: stored,
                  byId: indexMap(stored),
                }
        }
        return result
      } finally {
        await release()
      }
    })
    this.chain = run.catch(() => {})
    return run
  }
}
