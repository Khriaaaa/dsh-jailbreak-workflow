/**
 * dsh-jailbreak-workflow — 自动更新检测与官方工作流目录共享类型 & 严格 Semver 比对。
 *
 * 浏览器与宿主两侧共用（零 Node 依赖）。
 *
 * @module @minglink/dsh-jailbreak-workflow/shared/update
 */

export interface ParsedSemver {
  major: number
  minor: number
  patch: number
  prerelease: readonly (string | number)[]
}

const SEMVER_RE = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/u

/** 解析 semver（允许前导 `v`）；不合法返回 `null`。 */
export function parseSemver(raw: string): ParsedSemver | null {
  const match = SEMVER_RE.exec(raw.trim())
  if (match === null) return null
  const major = Number(match[1])
  const minor = Number(match[2])
  const patch = Number(match[3])
  if (
    !Number.isSafeInteger(major) ||
    !Number.isSafeInteger(minor) ||
    !Number.isSafeInteger(patch)
  ) {
    return null
  }
  const preRaw = match[4]
  const prerelease =
    preRaw === undefined
      ? []
      : preRaw.split('.').map((part) => (/^\d+$/u.test(part) ? Number(part) : part))
  return { major, minor, patch, prerelease }
}

/**
 * 严格 Semver 2.0.0 比对：`a < b` ⇒ `-1`，`a === b` ⇒ `0`，`a > b` ⇒ `1`。
 * 任意一侧不可解析时返回 `0`（避免误报更新）。
 */
export function compareSemver(a: string, b: string): -1 | 0 | 1 {
  const pa = parseSemver(a)
  const pb = parseSemver(b)
  if (pa === null || pb === null) return 0
  if (pa.major !== pb.major) return pa.major < pb.major ? -1 : 1
  if (pa.minor !== pb.minor) return pa.minor < pb.minor ? -1 : 1
  if (pa.patch !== pb.patch) return pa.patch < pb.patch ? -1 : 1

  const aPre = pa.prerelease
  const bPre = pb.prerelease
  if (aPre.length === 0 && bPre.length === 0) return 0
  if (aPre.length === 0) return 1
  if (bPre.length === 0) return -1
  const len = Math.max(aPre.length, bPre.length)
  for (let i = 0; i < len; i += 1) {
    const ai = aPre[i]
    const bi = bPre[i]
    if (ai === undefined) return -1
    if (bi === undefined) return 1
    if (ai === bi) continue
    if (typeof ai === 'number' && typeof bi === 'number') return ai < bi ? -1 : 1
    if (typeof ai === 'number') return -1
    if (typeof bi === 'number') return 1
    return ai < bi ? -1 : 1
  }
  return 0
}

/** 候选版本是否严格高于当前版本。 */
export function isNewerVersion(current: string, candidate: string): boolean {
  return compareSemver(current, candidate) < 0
}

/** 插件本体（GitHub Release）的更新状态。 */
export interface PluginUpdateInfo {
  currentVersion: string
  latestVersion: string
  tag: string
  updateAvailable: boolean
  publishedAt: string
  releaseUrl: string
  notes: string
  localZipUrl: string | null
  tarballUrl: string | null
}

/** `catalog.json` 里的单条工作流包记录。 */
export interface CatalogWorkflowEntry {
  name: string
  version: number
  nodeCount: number
  edgeCount: number
  stepCount: number
  skills: string[]
  note: string
  file: string
  downloadUrl: string
  sha256: string
  bytes: number
  updatedAt: string
}

/** 官方工作流包相对于本机仓储的状态。 */
export type WorkflowPackUpdateStatus = 'up_to_date' | 'update_available' | 'not_installed'

/** 结合本机版本信息后的单条官方工作流包状态。 */
export interface WorkflowPackUpdateEntry extends CatalogWorkflowEntry {
  status: WorkflowPackUpdateStatus
  /** 本机已保存的最高版本号；没有保存过版本（或未安装）时为 `null`。 */
  localVersion: number | null
  /** 本机是否存在同名工作流。 */
  localExists: boolean
}

/** 完整双层更新检查结果（插件本体 + 官方工作流库）。 */
export interface UpdateCheckResult {
  status: 'ok' | 'offline' | 'disabled' | 'error'
  checkedAt: string
  cached: boolean
  currentVersion: string
  plugin: PluginUpdateInfo | null
  packs: WorkflowPackUpdateEntry[]
  updatablePackCount: number
  newPackCount: number
  error?: string
}

/** `update/check` 请求入参。 */
export interface UpdateCheckRequest {
  force?: boolean
}

/** `update/installPack` 请求入参。 */
export interface UpdateInstallPackRequest {
  name: string
  /** 是否覆盖已有同名但内容不同的 Skill（官方工作流更新默认为 `true`）。 */
  overwriteSkills?: boolean
}

/** `update/installPack` 回执。 */
export interface UpdateInstallPackResponse {
  name: string
  mode: 'new' | 'merge'
  version: number
  versionsAdded: number[]
  skills: string[]
  sha256: string
}
