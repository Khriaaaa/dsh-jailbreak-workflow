/**
 * 宿主存储层大规模并发与稳定性测试：
 * - 500 张工作流 + 500 个运行实例：无 EMFILE、列表与记忆引用扫描走缓存、批量清理正常；
 * - racy-stat 边界验证：同毫秒同字节数外部覆盖 `state.yaml` 不漏检；
 * - 并发原子写与仓储保存不破坏 JSON 完整性。
 */

import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { RunService } from '../../src/host/runs/service.ts'
import { storageAction } from '../../src/host/runs/storage.ts'
import { writeFileAtomic } from '../../src/host/store/atomic.ts'
import { IO_CONCURRENCY, mapLimit } from '../../src/host/store/concurrency.ts'
import { createMemory, memoryUsage } from '../../src/host/store/memories.ts'
import { createRepository, reportProblems } from '../../src/host/store/repository.ts'
import { NODE_TYPE, RESOURCE_TYPE, type WorkflowDocument } from '../../src/shared/types.ts'
import { validateDocument } from '../../src/shared/validate.ts'

const dirs: string[] = []

async function makeTempDir(prefix: string): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), prefix))
  dirs.push(dir)
  return dir
}

afterEach(async () => {
  await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })))
})

function sampleDoc(index: number, withMemoryId?: string): WorkflowDocument {
  const nodes: WorkflowDocument['nodes'] = [
    {
      id: 'recon',
      type: NODE_TYPE,
      position: { x: 0, y: 0 },
      data: { label: `侦察 ${index}`, prompt: `分析目标样本 #${index}` },
    },
    {
      id: 'report',
      type: NODE_TYPE,
      position: { x: 260, y: 0 },
      data: { label: `结论 ${index}`, prompt: `整理样本 #${index} 的逆向报告` },
    },
  ]
  if (withMemoryId !== undefined) {
    nodes.push({
      id: `mem-${withMemoryId}`,
      type: RESOURCE_TYPE,
      position: { x: 0, y: 180 },
      data: {
        label: '全局逆向记忆',
        preset: { kind: 'memory', type: 'workflow', memory: withMemoryId },
        items: [{ kind: 'folder', value: `{memory}/${withMemoryId}` }],
      },
    })
  }
  return {
    nodes,
    edges: [
      {
        id: 'e-recon-report',
        source: 'recon',
        target: 'report',
        sourceHandle: null,
        targetHandle: null,
      },
    ],
    viewport: { x: 0, y: 0, zoom: 1 },
    settings: { runState: true, mode: 'subagent' },
  }
}

describe('宿主存储大规模工作流与运行实例稳定性', () => {
  it('500 张工作流 + 记忆引用快路径：无句柄耗尽且二次列表走缓存', async () => {
    const dataDir = await makeTempDir('wl-scale-wf-')
    const repo = createRepository({
      dataDir,
      validate: (document, workflow) =>
        reportProblems(validateDocument(document, { workflowName: workflow, maxNodes: 500 })),
    })
    await repo.ensureLayout()

    const mem = await createMemory(
      { dataDir, repository: repo },
      { type: 'workflow', id: 're-kb', name: '逆向知识库' },
    )
    expect(mem.ok).toBe(true)

    const count = 500
    const indices = Array.from({ length: count }, (_, i) => i)
    await mapLimit(indices, IO_CONCURRENCY, async (i) => {
      const name = `wf-${String(i).padStart(4, '0')}`
      const doc = sampleDoc(i, i % 10 === 0 ? 're-kb' : undefined)
      await writeFileAtomic(join(dataDir, 'workflows', `${name}.json`), `${JSON.stringify(doc)}\n`)
    })

    const first = await repo.list()
    expect(first.workflows.length).toBe(count)
    expect(first.workflows.every((entry) => entry.invalid !== true)).toBe(true)
    expect(first.workflows.every((entry) => entry.edgeCount === 1)).toBe(true)

    const warmStart = performance.now()
    const second = await repo.list()
    const warmMs = performance.now() - warmStart
    expect(second.workflows.length).toBe(count)
    expect(second.workflows.every((entry) => entry.edgeCount === 1)).toBe(true)
    expect(warmMs).toBeLessThan(3000)

    // 记忆引用扫描走元数据缓存快路径
    const usage = await memoryUsage(repo)
    expect(usage.get('re-kb')?.length).toBe(50)
  }, 30_000)

  it('500 个运行实例：列表、单遍存储统计、批量清理已结束实例均稳定通过', async () => {
    const dataDir = await makeTempDir('wl-scale-runs-')
    const cwd = await makeTempDir('wl-scale-cwd-')
    const runs = new RunService({
      dataDir: () => dataDir,
      validate: (document, workflow) =>
        reportProblems(validateDocument(document, { workflowName: workflow, maxNodes: 500 })),
    })

    const doc = sampleDoc(1)
    const count = 500
    const createdIds: string[] = []
    // 有界并发建 500 个实例（覆盖 prepare + 写快照 + 写 state.yaml + 串行更新 instances.json）
    await mapLimit(
      Array.from({ length: count }, (_, i) => i),
      IO_CONCURRENCY,
      async (i) => {
        const res = await runs.prepare({
          workflow: `wf-${i % 20}`,
          document: doc,
          session: { id: `sess-${i % 10}`, cwd },
          reuse: false,
        })
        expect(res.ok).toBe(true)
        if (res.ok) createdIds.push(res.result.id)
      },
    )
    expect(createdIds.length).toBe(count)

    // 标记其中 200 个为 done，验证 clearFinished 批量移除
    await mapLimit(createdIds.slice(0, 200), IO_CONCURRENCY, async (id) => {
      const patched = await runs.state(id, {}, { status: 'done' })
      expect(patched.ok).toBe(true)
    })

    const listed = await runs.list(undefined, true)
    expect(listed.length).toBe(count)
    expect(listed.filter((item) => item.status === 'done').length).toBe(200)

    const statsBefore = await storageAction(runs, dataDir, 'stats')
    expect(statsBefore.instances).toBe(count)
    expect(statsBefore.finished).toBe(200)
    expect(statsBefore.instanceBytes).toBeGreaterThan(0)

    const afterClear = await storageAction(runs, dataDir, 'clearFinished')
    expect(afterClear.cleared).toBe(200)
    expect(afterClear.instances).toBe(300)
    expect(afterClear.finished).toBe(0)
  }, 60_000)

  it('racy-stat 保护：同毫秒同字节数外部修改 state.yaml 不会返回过期缓存', async () => {
    const dataDir = await makeTempDir('wl-racy-')
    const cwd = await makeTempDir('wl-racy-cwd-')
    const runs = new RunService({
      dataDir: () => dataDir,
      validate: (document, workflow) =>
        reportProblems(validateDocument(document, { workflowName: workflow, maxNodes: 500 })),
    })
    const doc = sampleDoc(7)
    const created = await runs.prepare({
      workflow: 'racy-wf',
      document: doc,
      session: { id: 's1', cwd },
      reuse: false,
    })
    expect(created.ok).toBe(true)
    if (!created.ok || created.result.statePath === undefined) return

    // 先触发缓存写入
    const before = await runs.list('s1', false)
    expect(before[0]?.status).toBe('pending')

    // 立即用相同字节数覆盖 status: pending -> status: running（7 字节 → 7 字节）
    const original = await readFile(created.result.statePath, 'utf8')
    const edited = original.replace('status: pending', 'status: running')
    expect(Buffer.byteLength(edited, 'utf8')).toBe(Buffer.byteLength(original, 'utf8'))
    await writeFile(created.result.statePath, edited, 'utf8')

    // 必须立即看到最新状态，绝不能被 stat 缓存吃掉
    const after = await runs.list('s1', false)
    expect(after[0]?.status).toBe('running')
  })

  it('高并发连续写入同一张工作流不会产生损坏 JSON', async () => {
    const dataDir = await makeTempDir('wl-concurrent-')
    const repo = createRepository({
      dataDir,
      validate: (document, workflow) =>
        reportProblems(validateDocument(document, { workflowName: workflow, maxNodes: 500 })),
    })
    await repo.ensureLayout()
    const created = await repo.create('concurrent-re')
    expect(created.ok).toBe(true)

    const results = await Promise.all(
      Array.from({ length: 30 }, (_, i) =>
        repo.writeNode('concurrent-re', {
          id: `step-${String(i).padStart(2, '0')}`,
          label: `步骤 ${i}`,
          content: `并发写入测试步骤 ${i}`,
        }),
      ),
    )
    expect(results.every((r) => r.ok)).toBe(true)

    const loaded = await repo.load('concurrent-re')
    expect(loaded.loadable).toBe(true)
    expect(loaded.document?.nodes.length).toBe(30)
  })
})
