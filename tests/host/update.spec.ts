import { createHash } from 'node:crypto'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { strToU8, zipSync } from 'fflate'
import { afterEach, describe, expect, it } from 'vitest'
import { createRepository, reportProblems } from '../../src/host/store/repository.ts'
import {
  checkUpdates,
  DEFAULT_CATALOG_URL,
  installCatalogPack,
} from '../../src/host/update/checker.ts'
import { PACK_FORMAT, PACK_KIND } from '../../src/shared/pack.ts'
import type { WorkflowDocument } from '../../src/shared/types.ts'
import { compareSemver, isNewerVersion, parseSemver } from '../../src/shared/update.ts'
import { validateDocument } from '../../src/shared/validate.ts'

const temps: string[] = []

async function makeTempDir(prefix: string): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), prefix))
  temps.push(dir)
  return dir
}

afterEach(async () => {
  while (temps.length > 0) {
    const dir = temps.pop()
    if (dir) await rm(dir, { recursive: true, force: true }).catch(() => {})
  }
})

describe('shared/update semver', () => {
  it('points default catalog to Minglink/dsh-workflows', () => {
    expect(DEFAULT_CATALOG_URL).toBe(
      'https://raw.githubusercontent.com/Minglink/dsh-workflows/master/catalog.json',
    )
  })

  it('parses and compares standard and prerelease versions strictly', () => {
    expect(parseSemver('v1.1.0')).toEqual({ major: 1, minor: 1, patch: 0, prerelease: [] })
    expect(parseSemver('bad')).toBeNull()
    expect(compareSemver('1.0.0', '1.1.0')).toBe(-1)
    expect(compareSemver('1.1.0', '1.1.0')).toBe(0)
    expect(compareSemver('1.2.0', '1.1.9')).toBe(1)
    expect(compareSemver('1.1.0-rc.1', '1.1.0')).toBe(-1)
    expect(compareSemver('1.1.0-rc.2', '1.1.0-rc.1')).toBe(1)
    expect(isNewerVersion('1.1.0', 'v1.2.0')).toBe(true)
    expect(isNewerVersion('1.1.0', 'v1.1.0')).toBe(false)
    expect(isNewerVersion('1.1.0', 'not-a-semver')).toBe(false)
  })
})

describe('host/update checker & verified pack sync', () => {
  const releaseUrl = 'https://api.github.com/repos/Minglink/dsh-jailbreak-workflow/releases/latest'
  const catalogUrl = 'https://catalog.example.org/catalog.json'

  function makeRepo(dataDir: string) {
    const validate = (doc: WorkflowDocument, wf: string) =>
      reportProblems(validateDocument(doc, { workflowName: wf, maxNodes: 400 }))
    return {
      validate,
      repository: createRepository({ dataDir, validate }),
    }
  }

  it('caches within TTL, sends ETag on refresh, and handles 304 Not Modified without losing data', async () => {
    const dataDir = await makeTempDir('jbwf-upd-cache-')
    const { repository } = makeRepo(dataDir)
    await repository.ensureLayout()

    const seenHeaders: Array<{ url: string; etag: string | null }> = []
    let nowMs = 1_700_000_000_000

    const mockFetch: typeof fetch = async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString()
      const headers = new Headers(init?.headers)
      seenHeaders.push({ url, etag: headers.get('if-none-match') })

      if (url === releaseUrl) {
        if (headers.get('if-none-match') === '"rel-v120"') {
          return new Response(null, { status: 304 })
        }
        return new Response(
          JSON.stringify({
            tag_name: 'v1.2.0',
            published_at: '2026-12-10T00:00:00Z',
            html_url: 'https://github.com/Minglink/dsh-jailbreak-workflow/releases/tag/v1.2.0',
            body: 'Performance boost + new features',
            assets: [
              {
                name: 'dsh-jailbreak-workflow-local.zip',
                browser_download_url:
                  'https://github.com/Minglink/dsh-jailbreak-workflow/releases/download/v1.2.0/dsh-jailbreak-workflow-local.zip',
              },
              {
                name: 'minglink-dsh-jailbreak-workflow-1.2.0.tgz',
                browser_download_url:
                  'https://github.com/Minglink/dsh-jailbreak-workflow/releases/download/v1.2.0/minglink-dsh-jailbreak-workflow-1.2.0.tgz',
              },
            ],
          }),
          { status: 200, headers: { etag: '"rel-v120"' } },
        )
      }
      if (url === catalogUrl) {
        if (headers.get('if-none-match') === '"cat-1"') {
          return new Response(null, { status: 304 })
        }
        return new Response(
          JSON.stringify({
            format: 1,
            workflows: [
              {
                name: 'reading-notes',
                version: 4,
                nodeCount: 1,
                edgeCount: 0,
                stepCount: 1,
                skills: [],
                note: 'v4',
                file: 'workflows/reading-notes.wf.zip',
                downloadUrl: 'https://github.com/example/catalog/raw/main/reading-notes.wf.zip',
                sha256: 'a'.repeat(64),
                bytes: 1000,
                updatedAt: '2026-12-09T00:00:00Z',
              },
            ],
          }),
          { status: 200, headers: { etag: '"cat-1"' } },
        )
      }
      return new Response('not found', { status: 404 })
    }

    const first = await checkUpdates({
      dataDir,
      repository,
      currentVersion: '1.1.0',
      catalogUrl,
      fetchImpl: mockFetch,
      now: () => nowMs,
      ttlMs: 60_000,
    })
    expect(first.status).toBe('ok')
    expect(first.cached).toBe(false)
    expect(first.plugin?.updateAvailable).toBe(true)
    expect(first.plugin?.latestVersion).toBe('1.2.0')
    expect(first.plugin?.localZipUrl).toContain('dsh-jailbreak-workflow-local.zip')
    expect(first.newPackCount).toBe(1)
    expect(seenHeaders).toHaveLength(2)

    // Within TTL: zero network calls!
    nowMs += 10_000
    const second = await checkUpdates({
      dataDir,
      repository,
      currentVersion: '1.1.0',
      catalogUrl,
      fetchImpl: mockFetch,
      now: () => nowMs,
      ttlMs: 60_000,
    })
    expect(second.cached).toBe(true)
    expect(second.plugin?.latestVersion).toBe('1.2.0')
    expect(seenHeaders).toHaveLength(2)

    // After TTL: sends If-None-Match ETags and preserves cached payload on 304!
    nowMs += 120_000
    const third = await checkUpdates({
      dataDir,
      repository,
      currentVersion: '1.1.0',
      catalogUrl,
      fetchImpl: mockFetch,
      now: () => nowMs,
      ttlMs: 60_000,
    })
    expect(third.status).toBe('ok')
    expect(third.cached).toBe(false)
    expect(third.plugin?.latestVersion).toBe('1.2.0')
    expect(seenHeaders).toHaveLength(4)
    expect(seenHeaders[2]?.etag).toBe('"rel-v120"')
    expect(seenHeaders[3]?.etag).toBe('"cat-1"')
  })

  it('checks official Minglink/dsh-workflows catalog by default and supports opting out with empty catalogUrl', async () => {
    const dataDir = await makeTempDir('wf-update-empty-')
    const { repository } = makeRepo(dataDir)
    await repository.ensureLayout()
    await writeFile(
      join(dataDir, '.update-cache.json'),
      JSON.stringify({
        format: 1,
        checkedAtMs: Date.now(),
        catalog: [{ name: 'previous-catalog', version: 1 }],
      }),
    )
    const urls: string[] = []
    const fetchImpl: typeof fetch = async (input) => {
      const url = String(input)
      urls.push(url)
      if (url === DEFAULT_CATALOG_URL) {
        return Response.json({ format: 1, workflows: [] })
      }
      return Response.json({ tag_name: 'v1.3.0', assets: [] })
    }
    const result = await checkUpdates({ dataDir, repository, fetchImpl })
    expect(urls).toEqual([releaseUrl, DEFAULT_CATALOG_URL])
    expect(result.packs).toEqual([])
    expect(result.status).toBe('ok')

    urls.length = 0
    const optOut = await checkUpdates({ dataDir, repository, catalogUrl: '', fetchImpl })
    expect(urls).toEqual([releaseUrl])
    expect(optOut.packs).toEqual([])
    expect(optOut.status).toBe('ok')
  })

  it('degrades cleanly when offline or disabled', async () => {
    const dataDir = await makeTempDir('jbwf-upd-off-')
    const { repository } = makeRepo(dataDir)
    await repository.ensureLayout()

    const disabled = await checkUpdates({
      dataDir,
      repository,
      enabled: false,
      currentVersion: '1.1.0',
    })
    expect(disabled.status).toBe('disabled')
    expect(disabled.plugin).toBeNull()

    const offline = await checkUpdates({
      dataDir,
      repository,
      currentVersion: '1.1.0',
      fetchImpl: async () => {
        throw new Error('ENETUNREACH')
      },
    })
    expect(offline.status).toBe('offline')
    expect(offline.error).toContain('ENETUNREACH')
  })

  it('verifies SHA-256 and allowlisted host, then installs and non-destructively merges official packs', async () => {
    const dataDir = await makeTempDir('jbwf-upd-sync-')
    const skillsRoot = await makeTempDir('jbwf-upd-skills-')
    const { repository, validate } = makeRepo(dataDir)
    await repository.ensureLayout()

    // Generate independent revisions in memory. Nothing ships with the plugin.
    const versions = [1, 2, 3, 4].map((n) => ({ n, createdAt: n, note: String(n), nodeCount: 1 }))
    const files: Record<string, Uint8Array> = {}
    files['manifest.json'] = strToU8(
      JSON.stringify({
        format: PACK_FORMAT,
        kind: PACK_KIND,
        plugin: '1.2.0',
        exportedAt: '',
        workflow: { name: 'reading-notes' },
        current: 4,
        versions,
        assets: [],
        skills: [],
        external: [],
      }),
    )
    for (const version of versions) {
      files[`versions/${version.n}.json`] = strToU8(
        JSON.stringify({
          format: 1,
          ...version,
          document: {
            nodes: [
              {
                id: 'notes',
                type: 'wfNode',
                position: { x: 0, y: 0 },
                data: { label: 'Notes', prompt: `Summarize chapter ${version.n}` },
              },
            ],
            edges: [],
            viewport: { x: 0, y: 0, zoom: 1 },
          },
        }),
      )
    }
    const presetBytes = Buffer.from(zipSync(files))
    const presetSha = createHash('sha256').update(presetBytes).digest('hex')
    const packUrl = 'https://github.com/example/catalog/raw/main/reading-notes.wf.zip'

    const makeFetch = (opts: { sha: string; url: string }): typeof fetch => {
      return async (input) => {
        const u = typeof input === 'string' ? input : input.toString()
        if (u === releaseUrl) {
          return new Response(JSON.stringify({ tag_name: 'v1.1.0', assets: [] }), { status: 200 })
        }
        if (u === catalogUrl) {
          return new Response(
            JSON.stringify({
              format: 1,
              workflows: [
                {
                  name: 'reading-notes',
                  version: 4,
                  nodeCount: 1,
                  edgeCount: 0,
                  stepCount: 1,
                  skills: [],
                  note: 'v4',
                  file: 'workflows/reading-notes.wf.zip',
                  downloadUrl: opts.url,
                  sha256: opts.sha,
                  bytes: presetBytes.length,
                  updatedAt: '2026-12-09T00:00:00Z',
                },
              ],
            }),
            { status: 200 },
          )
        }
        if (u === opts.url) {
          return new Response(presetBytes, { status: 200 })
        }
        return new Response('not found', { status: 404 })
      }
    }

    const packDeps = () => ({
      dataDir,
      repository,
      skillsRoot,
      plugin: '1.1.0',
      validate,
    })

    // 1. Rejects untrusted non-GitHub host
    const badHost = await installCatalogPack(
      {
        dataDir,
        repository,
        packDeps,
        catalogUrl,
        currentVersion: '1.1.0',
        fetchImpl: makeFetch({ sha: presetSha, url: 'https://evil.example.com/fake.wf.zip' }),
        ttlMs: 0,
      },
      { name: 'reading-notes' },
    )
    expect(badHost.ok).toBe(false)
    if (!badHost.ok) expect(badHost.error.message).toContain('非受信任来源')

    // 2. Rejects tampered SHA-256
    const badSha = await installCatalogPack(
      {
        dataDir,
        repository,
        packDeps,
        catalogUrl,
        currentVersion: '1.1.0',
        fetchImpl: makeFetch({ sha: 'f'.repeat(64), url: packUrl }),
        ttlMs: 0,
      },
      { name: 'reading-notes' },
    )
    expect(badSha.ok).toBe(false)
    if (!badSha.ok) expect(badSha.error.message).toContain('SHA-256 校验失败')

    // 3. Succeeds on verified SHA-256 + allowlisted host, then flips status to up_to_date!
    const validFetch = makeFetch({ sha: presetSha, url: packUrl })
    const installed = await installCatalogPack(
      {
        dataDir,
        repository,
        packDeps,
        catalogUrl,
        currentVersion: '1.1.0',
        fetchImpl: validFetch,
        ttlMs: 0,
      },
      { name: 'reading-notes' },
    )
    expect(installed.ok).toBe(true)
    if (installed.ok) {
      expect(installed.result.mode).toBe('new')
      expect(installed.result.sha256).toBe(presetSha)
      expect(installed.result.versionsAdded.length).toBeGreaterThanOrEqual(4)
    }

    const after = await checkUpdates({
      dataDir,
      repository,
      currentVersion: '1.1.0',
      catalogUrl,
      fetchImpl: validFetch,
    })
    expect(after.packs[0]?.status).toBe('up_to_date')
    expect(after.packs[0]?.localVersion).toBe(4)

    // 4. Subsequent sync runs in non-destructive merge mode
    const merged = await installCatalogPack(
      {
        dataDir,
        repository,
        packDeps,
        catalogUrl,
        currentVersion: '1.1.0',
        fetchImpl: validFetch,
      },
      { name: 'reading-notes' },
    )
    expect(merged.ok).toBe(true)
    if (merged.ok) expect(merged.result.mode).toBe('merge')
  })
})
