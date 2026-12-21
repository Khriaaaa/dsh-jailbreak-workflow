/**
 * dsh-jailbreak-workflow — 首次升级至 1.0.0 时的一次性非破坏性数据迁移。
 *
 * 当默认数据目录（`~/.dsh/jailbreak-workflow`）尚无任何业务数据且未写过迁移标记，
 * 同时同级旧目录存在已有数据时，自动把工作流、模板、版本、资料、记忆与实例索引
 * 复制到新目录；旧目录原样保留、不删不改，确保升级无缝且可随时回退。
 *
 * @module @minglink/dsh-jailbreak-workflow/host/store/migrate
 */

import { cp, mkdir, readdir, stat } from 'node:fs/promises'
import { basename, dirname, join, resolve } from 'node:path'
import { writeFileAtomic } from './atomic.ts'
import { isAbsentError, pathKind } from './paths.ts'

const DEFAULT_DATA_DIR_NAME = 'jailbreak-workflow'
const LEGACY_DATA_DIR_NAME = 'workflow-lite'
const MIGRATION_MARKER = '.migrated-from-legacy'

/** 迁移时需要复制的顶层业务目录与文件（不搬派生 `.dispatch/` 与 `.pack/` 暂存区）。 */
const MIGRATE_ENTRIES = [
  'workflows',
  'templates',
  'versions',
  'assets',
  'memories',
  'memory-versions',
  'runs',
  'instances.json',
  '.seeded-presets.json',
] as const

export interface LegacyMigrationResult {
  migrated: boolean
  copied: string[]
  source?: string
}

async function dirHasNonHiddenEntries(dir: string): Promise<boolean> {
  try {
    const entries = await readdir(dir)
    return entries.some((entry) => !entry.startsWith('.'))
  } catch (error) {
    if (isAbsentError(error)) return false
    throw error
  }
}

async function hasRealData(root: string): Promise<boolean> {
  if ((await pathKind(join(root, 'instances.json'))) === 'file') return true
  if (await dirHasNonHiddenEntries(join(root, 'workflows'))) return true
  if (await dirHasNonHiddenEntries(join(root, 'templates', 'nodes'))) return true
  if (await dirHasNonHiddenEntries(join(root, 'versions'))) return true
  if (await dirHasNonHiddenEntries(join(root, 'assets'))) return true
  if (await dirHasNonHiddenEntries(join(root, 'memories'))) return true
  if (await dirHasNonHiddenEntries(join(root, 'memory-versions'))) return true
  if (await dirHasNonHiddenEntries(join(root, 'runs'))) return true
  return false
}

/**
 * 首次启动时按需从同级旧数据目录一次性复制数据到 `dataDir`。
 *
 * 仅在以下条件全部满足时执行：
 * 1. 指定了 `legacyDir`，或 `dataDir` 末段目录名为 `jailbreak-workflow`；
 * 2. `dataDir` 下没有迁移标记文件，且尚无任何工作流/模板/记忆/实例数据；
 * 3. 旧目录存在且确实包含至少一项业务数据。
 */
export async function migrateLegacyDataDir(
  dataDir: string,
  legacyDir?: string,
): Promise<LegacyMigrationResult> {
  const target = resolve(dataDir)
  const source =
    legacyDir !== undefined
      ? resolve(legacyDir)
      : basename(target).toLowerCase() === DEFAULT_DATA_DIR_NAME
        ? join(dirname(target), LEGACY_DATA_DIR_NAME)
        : null
  if (source === null || source === target) return { migrated: false, copied: [] }

  if ((await pathKind(join(target, MIGRATION_MARKER))) !== 'missing') {
    return { migrated: false, copied: [] }
  }
  if ((await pathKind(source)) !== 'dir') {
    return { migrated: false, copied: [] }
  }
  if (await hasRealData(target)) {
    return { migrated: false, copied: [] }
  }
  if (!(await hasRealData(source))) {
    return { migrated: false, copied: [] }
  }

  await mkdir(target, { recursive: true })
  const copied: string[] = []
  for (const entry of MIGRATE_ENTRIES) {
    const srcPath = join(source, entry)
    const info = await stat(srcPath).catch(() => null)
    if (info === null) continue
    const dstPath = join(target, entry)
    await cp(srcPath, dstPath, { recursive: true, force: false, errorOnExist: false })
    copied.push(entry)
  }

  await writeFileAtomic(
    join(target, MIGRATION_MARKER),
    `${JSON.stringify({ migratedAt: new Date().toISOString(), copied }, null, 2)}\n`,
  )
  return { migrated: copied.length > 0, copied, source }
}
