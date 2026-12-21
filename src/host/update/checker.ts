/**
 * dsh-jailbreak-workflow — 双层自动更新检测与 SHA-256 校验安全同步引擎。
 *
 * 两层检查共用同一份 `<dataDir>/.update-cache.json`（原子写盘、6 小时 TTL、ETag 304 省配额、
 * 5 秒硬超时、断网静默回退）：
 * 1. 插件本体：GitHub Releases `latest` API → 严格 semver 比对 + `local.zip`/`.tgz` 资产直链；
 * 2. 工作流库：`catalog.json` → 对比本机仓储版本，并支持按
 *    HTTPS 白名单下载 + SHA-256 核验 + 非破坏性 `merge` 导入。
 *
 * 零外部运行时依赖（纯 Node 22 `fetch` + `node:crypto` + `node:fs`）。
 *
 * @module @minglink/dsh-jailbreak-workflow/host/update/checker
 */

import { createHash } from 'node:crypto'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { PackMemoryAction, PackSkillAction } from '../../shared/pack.ts'
import {
  type CatalogWorkflowEntry,
  isNewerVersion,
  type PluginUpdateInfo,
  type UpdateCheckResult,
  type UpdateInstallPackRequest,
  type UpdateInstallPackResponse,
  type WorkflowPackUpdateEntry,
  type WorkflowPackUpdateStatus,
} from '../../shared/update.ts'
import type { PackDeps } from '../pack/exporter.ts'
import { applyPack, inspectPack } from '../pack/importer.ts'
import { discard, IN_ZIP, newStage } from '../pack/staging.ts'
import { ensureDir, readFileText, writeFileAtomic } from '../store/atomic.ts'
import type { Outcome, Repository } from '../store/repository.ts'
import { pluginVersion } from '../version.ts'

export const DEFAULT_RELEASE_API_URL =
  'https://api.github.com/repos/Minglink/dsh-jailbreak-workflow/releases/latest'

/** 官方工作流库默认目录：`Minglink/dsh-workflows/catalog.json`（可通过环境变量覆盖或清空）。 */
export const DEFAULT_CATALOG_URL =
  'https://raw.githubusercontent.com/Minglink/dsh-workflows/master/catalog.json'

/** 默认缓存有效期：6 小时。 */
export const DEFAULT_UPDATE_TTL_MS = 6 * 60 * 60 * 1000

/** 默认检查请求超时：5 秒（离线/内网快速失败，绝不卡死启动）。 */
export const DEFAULT_CHECK_TIMEOUT_MS = 5_000

/** 工作流包下载超时：30 秒。 */
export const DEFAULT_DOWNLOAD_TIMEOUT_MS = 30_000

/** 单包下载大小硬上限：32 MiB（防止恶意超大流）。 */
export const MAX_PACK_DOWNLOAD_BYTES = 32 * 1024 * 1024

const CACHE_FILE_NAME = '.update-cache.json'

const ALLOWED_DOWNLOAD_HOSTS = new Set([
  'github.com',
  'raw.githubusercontent.com',
  'objects.githubusercontent.com',
  'release-assets.githubusercontent.com',
])

interface CachedReleaseData {
  tag: string
  latestVersion: string
  publishedAt: string
  releaseUrl: string
  notes: string
  localZipUrl: string | null
  tarballUrl: string | null
}

interface UpdateCacheDisk {
  format: 1
  sourceHash?: string
  checkedAtMs: number
  releaseEtag?: string
  release?: CachedReleaseData | null
  catalogEtag?: string
  catalog?: CatalogWorkflowEntry[]
}

export interface UpdateCheckerDeps {
  dataDir: string
  repository: Repository
  /** 当前插件版本；缺省走 `pluginVersion()`。 */
  currentVersion?: string
  /** 是否开启自动更新检查（来自配置 `checkUpdates`）；`false` 时非 `force` 请求直接返回 `disabled`。 */
  enabled?: boolean
  /** 覆盖缓存 TTL（测试用）。 */
  ttlMs?: number
  /** 覆盖检查超时（测试用）。 */
  timeoutMs?: number
  /** 覆盖 Release API URL（镜像或测试用）。 */
  releaseApiUrl?: string
  /** 覆盖 Catalog URL（镜像或测试用）。 */
  catalogUrl?: string
  /** 自定义 fetch 实现（单测注入用）。 */
  fetchImpl?: typeof fetch
  /** 当前时间戳函数（单测用）。 */
  now?: () => number
}

export interface UpdateInstallDeps extends UpdateCheckerDeps {
  packDeps: () => PackDeps
  workspaceDir?: string
}

function isDisabledByEnv(): boolean {
  const raw = process.env.JAILBREAK_WORKFLOW_DISABLE_UPDATE_CHECK?.trim().toLowerCase()
  return raw === '1' || raw === 'true' || raw === 'yes'
}

function resolveReleaseUrl(override?: string): string {
  return (
    override ??
    (process.env.JAILBREAK_WORKFLOW_UPDATE_RELEASE_URL?.trim() || DEFAULT_RELEASE_API_URL)
  )
}

function resolveCatalogUrl(override?: string): string {
  return (
    override ?? (process.env.JAILBREAK_WORKFLOW_UPDATE_CATALOG_URL?.trim() || DEFAULT_CATALOG_URL)
  )
}

function cachePath(dataDir: string): string {
  return join(dataDir, CACHE_FILE_NAME)
}

async function readCache(dataDir: string): Promise<UpdateCacheDisk | null> {
  const text = await readFileText(cachePath(dataDir))
  if (text === null) return null
  try {
    const parsed = JSON.parse(text) as Partial<UpdateCacheDisk>
    if (parsed.format !== 1 || typeof parsed.checkedAtMs !== 'number') return null
    return {
      format: 1,
      ...(typeof parsed.sourceHash === 'string' ? { sourceHash: parsed.sourceHash } : {}),
      checkedAtMs: parsed.checkedAtMs,
      ...(typeof parsed.releaseEtag === 'string' ? { releaseEtag: parsed.releaseEtag } : {}),
      ...(parsed.release !== undefined ? { release: parsed.release } : {}),
      ...(typeof parsed.catalogEtag === 'string' ? { catalogEtag: parsed.catalogEtag } : {}),
      ...(Array.isArray(parsed.catalog) ? { catalog: parsed.catalog } : {}),
    }
  } catch {
    return null
  }
}

async function writeCache(dataDir: string, cache: UpdateCacheDisk): Promise<void> {
  await ensureDir(dataDir).catch(() => {})
  await writeFileAtomic(cachePath(dataDir), `${JSON.stringify(cache, null, 2)}\n`).catch(() => {})
}

function parseReleasePayload(raw: unknown): CachedReleaseData | null {
  if (typeof raw !== 'object' || raw === null) return null
  const rec = raw as Record<string, unknown>
  const tag = typeof rec.tag_name === 'string' ? rec.tag_name.trim() : ''
  if (tag === '') return null
  const latestVersion = tag.replace(/^v/u, '')
  const publishedAt = typeof rec.published_at === 'string' ? rec.published_at : ''
  const releaseUrl =
    typeof rec.html_url === 'string' && rec.html_url !== ''
      ? rec.html_url
      : `https://github.com/Minglink/dsh-jailbreak-workflow/releases/tag/${encodeURIComponent(tag)}`
  const rawBody = typeof rec.body === 'string' ? rec.body.trim() : ''
  const notes = rawBody.length > 600 ? `${rawBody.slice(0, 600)}…` : rawBody

  let localZipUrl: string | null = null
  let tarballUrl: string | null = null
  if (Array.isArray(rec.assets)) {
    for (const item of rec.assets) {
      if (typeof item !== 'object' || item === null) continue
      const asset = item as Record<string, unknown>
      const name = typeof asset.name === 'string' ? asset.name : ''
      const url = typeof asset.browser_download_url === 'string' ? asset.browser_download_url : ''
      if (url === '') continue
      if (name.endsWith('-local.zip') || name.endsWith('.zip')) localZipUrl = url
      else if (name.endsWith('.tgz')) tarballUrl = url
    }
  }
  return { tag, latestVersion, publishedAt, releaseUrl, notes, localZipUrl, tarballUrl }
}

function parseCatalogPayload(raw: unknown): CatalogWorkflowEntry[] | null {
  if (typeof raw !== 'object' || raw === null) return null
  const rec = raw as Record<string, unknown>
  if (!Array.isArray(rec.workflows)) return null
  const out: CatalogWorkflowEntry[] = []
  for (const item of rec.workflows) {
    if (typeof item !== 'object' || item === null) continue
    const w = item as Record<string, unknown>
    const name = typeof w.name === 'string' ? w.name.trim() : ''
    const version = typeof w.version === 'number' && Number.isInteger(w.version) ? w.version : 0
    const downloadUrl = typeof w.downloadUrl === 'string' ? w.downloadUrl.trim() : ''
    const sha256 = typeof w.sha256 === 'string' ? w.sha256.trim().toLowerCase() : ''
    if (!name || version < 1 || !downloadUrl || !/^[0-9a-f]{64}$/u.test(sha256)) continue
    out.push({
      name,
      version,
      nodeCount: typeof w.nodeCount === 'number' ? w.nodeCount : 0,
      edgeCount: typeof w.edgeCount === 'number' ? w.edgeCount : 0,
      stepCount: typeof w.stepCount === 'number' ? w.stepCount : 0,
      skills: Array.isArray(w.skills)
        ? w.skills.filter((s): s is string => typeof s === 'string')
        : [],
      note: typeof w.note === 'string' ? w.note : '',
      file: typeof w.file === 'string' ? w.file : `workflows/${name}.wf.zip`,
      downloadUrl,
      sha256,
      bytes: typeof w.bytes === 'number' ? w.bytes : 0,
      updatedAt: typeof w.updatedAt === 'string' ? w.updatedAt : '',
    })
  }
  return out
}

interface FetchJsonResult {
  kind: 'ok' | 'not_modified' | 'error'
  data?: unknown
  etag?: string
  error?: string
}

async function fetchJsonWithEtag(
  url: string,
  etag: string | undefined,
  currentVer: string,
  timeoutMs: number,
  fetchImpl: typeof fetch,
): Promise<FetchJsonResult> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json, application/json',
    'User-Agent': `dsh-jailbreak-workflow/${currentVer || '1.4.0'}`,
  }
  if (etag) headers['If-None-Match'] = etag
  try {
    const res = await fetchImpl(url, {
      method: 'GET',
      headers,
      signal: AbortSignal.timeout(timeoutMs),
    })
    if (res.status === 304) {
      return { kind: 'not_modified', ...(etag ? { etag } : {}) }
    }
    if (!res.ok) {
      return { kind: 'error', error: `HTTP ${res.status} (${url})` }
    }
    const nextEtag = res.headers.get('etag') ?? undefined
    const data = (await res.json()) as unknown
    return { kind: 'ok', data, ...(nextEtag ? { etag: nextEtag } : {}) }
  } catch (err) {
    return {
      kind: 'error',
      error: err instanceof Error ? err.message : String(err),
    }
  }
}

async function enrichPacksWithLocalState(
  repository: Repository,
  catalog: readonly CatalogWorkflowEntry[],
): Promise<WorkflowPackUpdateEntry[]> {
  if (catalog.length === 0) return []
  const listed = await repository.list().catch(() => ({ workflows: [], templates: { nodes: [] } }))
  const localByLower = new Map(listed.workflows.map((w) => [w.name.toLowerCase(), w]))

  const entries: WorkflowPackUpdateEntry[] = []
  for (const item of catalog) {
    const local = localByLower.get(item.name.toLowerCase())
    if (local === undefined) {
      entries.push({
        ...item,
        status: 'not_installed',
        localVersion: null,
        localExists: false,
      })
      continue
    }
    let localVersion: number | null = null
    if ((local.versions ?? 0) > 0) {
      const vers = await repository.listVersions(local.name).catch(() => null)
      if (vers?.ok && vers.result.length > 0) {
        let maxN = 0
        for (const v of vers.result) {
          if (v.n > maxN) maxN = v.n
        }
        localVersion = maxN > 0 ? maxN : null
      }
    }
    const status: WorkflowPackUpdateStatus =
      localVersion !== null && localVersion >= item.version ? 'up_to_date' : 'update_available'
    entries.push({
      ...item,
      status,
      localVersion,
      localExists: true,
    })
  }
  return entries
}

function buildResult(args: {
  status: UpdateCheckResult['status']
  checkedAtMs: number
  cached: boolean
  currentVersion: string
  release: CachedReleaseData | null
  packs: WorkflowPackUpdateEntry[]
  error?: string
}): UpdateCheckResult {
  const plugin: PluginUpdateInfo | null =
    args.release === null
      ? null
      : {
          currentVersion: args.currentVersion,
          latestVersion: args.release.latestVersion,
          tag: args.release.tag,
          updateAvailable: isNewerVersion(args.currentVersion, args.release.latestVersion),
          publishedAt: args.release.publishedAt,
          releaseUrl: args.release.releaseUrl,
          notes: args.release.notes,
          localZipUrl: args.release.localZipUrl,
          tarballUrl: args.release.tarballUrl,
        }
  let updatablePackCount = 0
  let newPackCount = 0
  for (const p of args.packs) {
    if (p.status === 'update_available') updatablePackCount += 1
    else if (p.status === 'not_installed') newPackCount += 1
  }
  return {
    status: args.status,
    checkedAt: new Date(args.checkedAtMs).toISOString(),
    cached: args.cached,
    currentVersion: args.currentVersion,
    plugin,
    packs: args.packs,
    updatablePackCount,
    newPackCount,
    ...(args.error ? { error: args.error } : {}),
  }
}

/**
 * 检查插件本体与工作流库更新。
 *
 * - `force !== true` 且缓存仍在 TTL 内：零网络请求，直接返回缓存的远端数据 + 本机实时状态比对。
 * - 离线/超时/限流：不抛异常，优先回退到缓存数据，否则返回 `status: 'offline'`。
 */
export async function checkUpdates(
  deps: UpdateCheckerDeps,
  options: { force?: boolean } = {},
): Promise<UpdateCheckResult> {
  const now = deps.now ?? Date.now
  const nowMs = now()
  const currentVersion = deps.currentVersion ?? (pluginVersion() || '1.4.0')
  const force = options.force === true

  if (!force && (deps.enabled === false || isDisabledByEnv())) {
    return buildResult({
      status: 'disabled',
      checkedAtMs: nowMs,
      cached: false,
      currentVersion,
      release: null,
      packs: [],
    })
  }

  const ttlMs = deps.ttlMs ?? DEFAULT_UPDATE_TTL_MS
  const timeoutMs = deps.timeoutMs ?? DEFAULT_CHECK_TIMEOUT_MS
  const fetchImpl = deps.fetchImpl ?? fetch
  const releaseUrl = resolveReleaseUrl(deps.releaseApiUrl)
  const catalogUrl = resolveCatalogUrl(deps.catalogUrl)
  // Ignore data and ETags from an older catalog, including pre-1.2 caches.
  const sourceHash = createHash('sha256')
    .update(JSON.stringify([releaseUrl, catalogUrl]))
    .digest('hex')
  const stored = await readCache(deps.dataDir)
  const cached = stored?.sourceHash === sourceHash ? stored : null

  if (!force && cached !== null && nowMs - cached.checkedAtMs < ttlMs) {
    const packs = await enrichPacksWithLocalState(deps.repository, cached.catalog ?? [])
    return buildResult({
      status: 'ok',
      checkedAtMs: cached.checkedAtMs,
      cached: true,
      currentVersion,
      release: cached.release ?? null,
      packs,
    })
  }

  const [relRes, catRes] = await Promise.all([
    fetchJsonWithEtag(releaseUrl, cached?.releaseEtag, currentVersion, timeoutMs, fetchImpl),
    catalogUrl
      ? fetchJsonWithEtag(catalogUrl, cached?.catalogEtag, currentVersion, timeoutMs, fetchImpl)
      : null,
  ])

  let nextRelease = cached?.release ?? null
  let nextReleaseEtag = cached?.releaseEtag
  let releaseOk = false
  if (relRes.kind === 'ok') {
    const parsed = parseReleasePayload(relRes.data)
    if (parsed !== null) {
      nextRelease = parsed
      nextReleaseEtag = relRes.etag
      releaseOk = true
    }
  } else if (relRes.kind === 'not_modified' && cached?.release !== undefined) {
    releaseOk = true
  }

  let nextCatalog = cached?.catalog ?? []
  let nextCatalogEtag = cached?.catalogEtag
  let catalogOk = false
  if (catRes?.kind === 'ok') {
    const parsed = parseCatalogPayload(catRes.data)
    if (parsed !== null) {
      nextCatalog = parsed
      nextCatalogEtag = catRes.etag
      catalogOk = true
    }
  } else if (catRes?.kind === 'not_modified' && cached?.catalog !== undefined) {
    catalogOk = true
  }

  const errors: string[] = []
  if (relRes.kind === 'error' && relRes.error) errors.push(`Release: ${relRes.error}`)
  if (catRes?.kind === 'error' && catRes.error) errors.push(`Catalog: ${catRes.error}`)

  if (releaseOk || catalogOk) {
    await writeCache(deps.dataDir, {
      format: 1,
      sourceHash,
      checkedAtMs: nowMs,
      ...(nextReleaseEtag ? { releaseEtag: nextReleaseEtag } : {}),
      release: nextRelease,
      ...(nextCatalogEtag ? { catalogEtag: nextCatalogEtag } : {}),
      catalog: nextCatalog,
    })
  }

  const packs = await enrichPacksWithLocalState(deps.repository, nextCatalog)
  const anySuccess = releaseOk || catalogOk
  return buildResult({
    status: anySuccess ? 'ok' : 'offline',
    checkedAtMs: anySuccess ? nowMs : (cached?.checkedAtMs ?? nowMs),
    cached: !anySuccess && cached !== null,
    currentVersion,
    release: nextRelease,
    packs,
    ...(errors.length > 0 ? { error: errors.join('; ') } : {}),
  })
}

function isAllowedDownloadUrl(rawUrl: string, customCatalogUrl?: string): boolean {
  let parsed: URL
  try {
    parsed = new URL(rawUrl)
  } catch {
    return false
  }
  if (parsed.protocol === 'https:' && ALLOWED_DOWNLOAD_HOSTS.has(parsed.hostname.toLowerCase())) {
    return true
  }
  // 允许用户通过环境变量或测试参数显式指定的镜像源同源下载。
  const custom = customCatalogUrl ?? process.env.JAILBREAK_WORKFLOW_UPDATE_CATALOG_URL?.trim()
  if (custom) {
    try {
      const customOrigin = new URL(custom).origin
      if (parsed.origin === customOrigin) return true
    } catch {
      /* ignore */
    }
  }
  return false
}

async function downloadBoundedBytes(
  url: string,
  currentVer: string,
  timeoutMs: number,
  fetchImpl: typeof fetch,
): Promise<Outcome<Buffer>> {
  let res: Response
  try {
    res = await fetchImpl(url, {
      method: 'GET',
      headers: { 'User-Agent': `dsh-jailbreak-workflow/${currentVer || '1.4.0'}` },
      signal: AbortSignal.timeout(timeoutMs),
    })
  } catch (err) {
    return {
      ok: false,
      error: {
        code: 'io_error',
        message: `下载工作流包失败：${err instanceof Error ? err.message : String(err)}`,
      },
    }
  }
  if (!res.ok) {
    return {
      ok: false,
      error: { code: 'io_error', message: `下载工作流包失败：HTTP ${res.status}` },
    }
  }
  const lenHeader = res.headers.get('content-length')
  if (lenHeader !== null) {
    const declared = Number(lenHeader)
    if (Number.isFinite(declared) && declared > MAX_PACK_DOWNLOAD_BYTES) {
      return {
        ok: false,
        error: { code: 'invalid_args', message: `工作流包体积超出安全上限（32 MiB）` },
      }
    }
  }
  const arrBuf = await res.arrayBuffer()
  if (arrBuf.byteLength > MAX_PACK_DOWNLOAD_BYTES) {
    return {
      ok: false,
      error: { code: 'invalid_args', message: `工作流包体积超出安全上限（32 MiB）` },
    }
  }
  return { ok: true, result: Buffer.from(arrBuf) }
}

/**
 * 从官方 `catalog.json` 下载指定 `.wf.zip`，核验 SHA-256，并以非破坏性方式合并/安装到本机仓储。
 */
export async function installCatalogPack(
  deps: UpdateInstallDeps,
  request: UpdateInstallPackRequest,
): Promise<Outcome<UpdateInstallPackResponse>> {
  const targetName = request.name.trim()
  if (targetName === '') {
    return { ok: false, error: { code: 'invalid_args', message: '缺少要更新的工作流名称' } }
  }

  const check = await checkUpdates(deps, { force: false })
  let entry = check.packs.find((p) => p.name.toLowerCase() === targetName.toLowerCase())
  if (entry === undefined) {
    const fresh = await checkUpdates(deps, { force: true })
    entry = fresh.packs.find((p) => p.name.toLowerCase() === targetName.toLowerCase())
  }
  if (entry === undefined) {
    return {
      ok: false,
      error: {
        code: 'not_found',
        message: `工作流目录中未找到「${targetName}」`,
      },
    }
  }

  if (!isAllowedDownloadUrl(entry.downloadUrl, deps.catalogUrl)) {
    return {
      ok: false,
      error: {
        code: 'invalid_args',
        message: `拒绝从非受信任来源下载工作流包：${entry.downloadUrl}`,
      },
    }
  }

  const currentVersion = deps.currentVersion ?? (pluginVersion() || '1.4.0')
  const fetchImpl = deps.fetchImpl ?? fetch
  const downloaded = await downloadBoundedBytes(
    entry.downloadUrl,
    currentVersion,
    DEFAULT_DOWNLOAD_TIMEOUT_MS,
    fetchImpl,
  )
  if (!downloaded.ok) return downloaded

  const actualSha = createHash('sha256').update(downloaded.result).digest('hex')
  if (actualSha !== entry.sha256.toLowerCase()) {
    return {
      ok: false,
      error: {
        code: 'invalid_args',
        message: `工作流包「${entry.name}」SHA-256 校验失败（期望 ${entry.sha256.slice(0, 12)}…，实际 ${actualSha.slice(0, 12)}…），已拒绝导入`,
      },
    }
  }

  const stage = await newStage(deps.dataDir)
  try {
    await writeFile(join(stage.dir, IN_ZIP), downloaded.result)
    const packDeps = deps.packDeps()
    const preview = await inspectPack(packDeps, {
      token: stage.token,
      ...(deps.workspaceDir ? { cwd: deps.workspaceDir } : {}),
    })
    if (!preview.ok) return preview

    const overwriteSkills = request.overwriteSkills !== false
    const skills: Record<string, PackSkillAction> = {}
    for (const s of preview.result.skills) {
      if (s.state === 'new') skills[s.name] = 'install'
      else if (s.state === 'same') skills[s.name] = 'skip'
      else skills[s.name] = overwriteSkills ? 'overwrite' : 'skip'
    }

    const memories: Record<string, PackMemoryAction> = {}
    for (const m of preview.result.memories) {
      memories[m.id] = 'use'
    }

    const mode: 'new' | 'merge' = entry.localExists ? 'merge' : 'new'
    const applied = await applyPack(packDeps, {
      token: stage.token,
      mode,
      name: mode === 'merge' ? preview.result.name : preview.result.suggested,
      skills,
      memories,
    })
    if (!applied.ok) return applied

    return {
      ok: true,
      result: {
        name: applied.result.name,
        mode,
        version: entry.version,
        versionsAdded: applied.result.versions,
        skills: applied.result.skills.map((s) => s.as),
        sha256: actualSha,
      },
    }
  } finally {
    await discard(deps.dataDir, stage.token).catch(() => {})
  }
}
