import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { migrateLegacyDataDir } from '../../../src/host/store/migrate.ts'

const roots: string[] = []

async function makeTempRoot(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'jbwf-migrate-'))
  roots.push(dir)
  return dir
}

afterEach(async () => {
  while (roots.length > 0) {
    const dir = roots.pop()
    if (dir !== undefined) await rm(dir, { recursive: true, force: true })
  }
})

describe('migrateLegacyDataDir', () => {
  it('copies workflows, templates, versions, assets, memories, runs, and instances once without touching legacy dir', async () => {
    const root = await makeTempRoot()
    const legacy = join(root, 'workflow-lite')
    const target = join(root, 'jailbreak-workflow')

    await mkdir(join(legacy, 'workflows'), { recursive: true })
    await mkdir(join(legacy, 'templates', 'nodes'), { recursive: true })
    await mkdir(join(legacy, 'versions', 'demo'), { recursive: true })
    await mkdir(join(legacy, 'assets', 'demo'), { recursive: true })
    await mkdir(join(legacy, 'memories', 'mem-a'), { recursive: true })
    await mkdir(join(legacy, 'runs', '20261002-143012-a3f9'), { recursive: true })
    await mkdir(join(legacy, '.dispatch', 'demo'), { recursive: true })

    await writeFile(join(legacy, 'workflows', 'demo.json'), '{"nodes":[],"edges":[]}\n', 'utf8')
    await writeFile(join(legacy, 'templates', 'nodes', 'step.json'), '{"label":"Step"}\n', 'utf8')
    await writeFile(join(legacy, 'versions', 'demo', '1.json'), '{"n":1}\n', 'utf8')
    await writeFile(join(legacy, 'assets', 'demo', 'note.md'), 'hello\n', 'utf8')
    await writeFile(join(legacy, 'memories', 'mem-a.json'), '{"id":"mem-a"}\n', 'utf8')
    await writeFile(join(legacy, 'memories', 'mem-a', 'SKILL.md'), '# mem\n', 'utf8')
    await writeFile(join(legacy, 'runs', '20261002-143012-a3f9', 'graph.json'), '{}\n', 'utf8')
    await writeFile(join(legacy, 'instances.json'), '{"version":1,"instances":[],"current":{}}\n')
    await writeFile(join(legacy, '.dispatch', 'demo', 'ignored.md'), 'derived\n', 'utf8')

    const first = await migrateLegacyDataDir(target)
    expect(first.migrated).toBe(true)
    expect(first.copied).toEqual(
      expect.arrayContaining([
        'workflows',
        'templates',
        'versions',
        'assets',
        'memories',
        'runs',
        'instances.json',
      ]),
    )
    expect(await readFile(join(target, 'workflows', 'demo.json'), 'utf8')).toContain('"nodes"')
    expect(await readFile(join(target, 'assets', 'demo', 'note.md'), 'utf8')).toBe('hello\n')
    expect(await readFile(join(target, 'memories', 'mem-a', 'SKILL.md'), 'utf8')).toBe('# mem\n')
    // Derived .dispatch/ is intentionally left behind
    expect(existsSync(join(target, '.dispatch'))).toBe(false)
    // Legacy dir remains intact
    expect(existsSync(join(legacy, 'workflows', 'demo.json'))).toBe(true)
    expect(existsSync(join(target, '.migrated-from-legacy'))).toBe(true)

    // Deleting a migrated workflow and re-running does NOT re-import (marker guards idempotency)
    await rm(join(target, 'workflows', 'demo.json'))
    const second = await migrateLegacyDataDir(target)
    expect(second.migrated).toBe(false)
    expect(existsSync(join(target, 'workflows', 'demo.json'))).toBe(false)
  })

  it('is a no-op when target already has user data', async () => {
    const root = await makeTempRoot()
    const legacy = join(root, 'workflow-lite')
    const target = join(root, 'jailbreak-workflow')

    await mkdir(join(legacy, 'workflows'), { recursive: true })
    await mkdir(join(target, 'workflows'), { recursive: true })
    await writeFile(join(legacy, 'workflows', 'old.json'), '{"nodes":[],"edges":[]}\n', 'utf8')
    await writeFile(join(target, 'workflows', 'new.json'), '{"nodes":[],"edges":[]}\n', 'utf8')

    const result = await migrateLegacyDataDir(target)
    expect(result.migrated).toBe(false)
    expect(existsSync(join(target, 'workflows', 'old.json'))).toBe(false)
    expect(existsSync(join(target, 'workflows', 'new.json'))).toBe(true)
  })

  it('is a no-op for custom non-default dataDir names unless legacyDir is explicitly given', async () => {
    const root = await makeTempRoot()
    const legacy = join(root, 'workflow-lite')
    const custom = join(root, 'my-custom-dir')

    await mkdir(join(legacy, 'workflows'), { recursive: true })
    await writeFile(join(legacy, 'workflows', 'old.json'), '{"nodes":[],"edges":[]}\n', 'utf8')

    const skipped = await migrateLegacyDataDir(custom)
    expect(skipped.migrated).toBe(false)
    expect(existsSync(join(custom, 'workflows', 'old.json'))).toBe(false)
  })
})
