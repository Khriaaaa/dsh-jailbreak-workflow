/**
 * 大规模工作流（数百步骤、多循环体、多分支、多资源与多输入）的性能与逐字节可复现性测试。
 * 覆盖逆向工程等重计算场景：图分析、四级校验、计划与任务编译、运行状态校验与游标推导、行键线性求解。
 */

import { describe, expect, it } from 'vitest'
import { claimRowKey, resolveRowKeys, rowKey } from '../../src/client/model/rowKeys.ts'
import { buildFullText, buildPlan, buildTaskTexts, planIdOf } from '../../src/shared/compile.ts'
import { analyzeGraph } from '../../src/shared/graph.ts'
import { runCursor } from '../../src/shared/runCursor.ts'
import {
  graphFacts,
  initialRunState,
  type RunState,
  validateRunState,
} from '../../src/shared/runState.ts'
import {
  INPUT_TYPE,
  NODE_TYPE,
  type PlanFacts,
  RESOURCE_TYPE,
  type WorkflowDocument,
  type WorkflowEdge,
  type WorkflowNode,
} from '../../src/shared/types.ts'
import { validateDocument } from '../../src/shared/validate.ts'

/**
 * 构造一张 600 步的逆向分析大图：
 * - 100 个阶段，每阶段 6 步（反汇编 → 特征提取 → 静态分析 / 动态跟踪双分支 → 汇聚审查 → 循环回退或进入下阶段）
 * - 每阶段含读写资源节点与全局共享资源、以及 10 个用户输入节点
 */
function buildLargeReverseWorkflow(stages = 100): WorkflowDocument {
  const nodes: WorkflowNode[] = []
  const edges: WorkflowEdge[] = []

  // 全局共享资源（不连线，交给所有步骤）
  nodes.push({
    id: 'res-global-rules',
    type: RESOURCE_TYPE,
    position: { x: 0, y: 0 },
    data: {
      label: '逆向约定',
      items: [{ kind: 'file', value: 'docs/re-rules.md', note: '统一地址与符号记录规范' }],
    },
  })

  // 10 个输入节点（部分全局、部分连到特定阶段）
  for (let i = 0; i < 10; i += 1) {
    const inputId = `in-${String(i).padStart(2, '0')}`
    nodes.push({
      id: inputId,
      type: INPUT_TYPE,
      position: { x: i * 160, y: -180 },
      data: {
        question: `逆向参数 ${i}`,
        default: `val-${i}`,
      },
    })
    if (i < 5) {
      edges.push({
        id: `e-${inputId}-s${String(i).padStart(3, '0')}-disasm`,
        source: inputId,
        target: `s${String(i).padStart(3, '0')}-disasm`,
        sourceHandle: null,
        targetHandle: null,
      })
    }
  }

  for (let s = 0; s < stages; s += 1) {
    const tag = `s${String(s).padStart(3, '0')}`
    const disasm = `${tag}-disasm`
    const feat = `${tag}-feat`
    const stat = `${tag}-static`
    const dyn = `${tag}-dynamic`
    const merge = `${tag}-merge`
    const verify = `${tag}-verify`
    const res = `res-${tag}-report`

    const stepIds = [disasm, feat, stat, dyn, merge, verify]
    for (let k = 0; k < stepIds.length; k += 1) {
      const id = stepIds[k] as string
      nodes.push({
        id,
        type: NODE_TYPE,
        position: { x: s * 320, y: k * 140 },
        data: {
          label: `阶段 ${s} 步骤 ${k}`,
          prompt: `对目标模块 ${tag} 执行步骤 ${id}，产出可验证的逆向证据。`,
        },
      })
    }

    nodes.push({
      id: res,
      type: RESOURCE_TYPE,
      position: { x: s * 320 + 160, y: 420 },
      data: {
        label: `阶段 ${s} 报告`,
        items: [{ kind: 'file', value: `reports/${tag}.md`, note: '本阶段函数签名与调用链' }],
      },
    })

    // 阶段内部流：disasm -> feat -> (static | dynamic) -> merge -> verify; verify --fail--> disasm
    edges.push(
      {
        id: `e-${disasm}-${feat}`,
        source: disasm,
        target: feat,
        sourceHandle: null,
        targetHandle: null,
      },
      {
        id: `e-${feat}-${stat}-static`,
        source: feat,
        target: stat,
        sourceHandle: null,
        targetHandle: null,
        data: { when: 'static' },
      },
      {
        id: `e-${feat}-${dyn}-dynamic`,
        source: feat,
        target: dyn,
        sourceHandle: null,
        targetHandle: null,
        data: { when: 'dynamic' },
      },
      {
        id: `e-${stat}-${merge}`,
        source: stat,
        target: merge,
        sourceHandle: null,
        targetHandle: null,
      },
      {
        id: `e-${dyn}-${merge}`,
        source: dyn,
        target: merge,
        sourceHandle: null,
        targetHandle: null,
      },
      {
        id: `e-${merge}-${verify}`,
        source: merge,
        target: verify,
        sourceHandle: null,
        targetHandle: null,
      },
      {
        id: `e-${verify}-${disasm}-fail`,
        source: verify,
        target: disasm,
        sourceHandle: null,
        targetHandle: null,
        data: { when: 'fail' },
      },
      // 资源写与读
      {
        id: `e-${merge}-${res}`,
        source: merge,
        target: res,
        sourceHandle: null,
        targetHandle: null,
      },
      {
        id: `e-${res}-${verify}`,
        source: res,
        target: verify,
        sourceHandle: null,
        targetHandle: null,
      },
    )

    // 衔接下一阶段
    if (s + 1 < stages) {
      const nextDisasm = `s${String(s + 1).padStart(3, '0')}-disasm`
      edges.push({
        id: `e-${verify}-${nextDisasm}-pass`,
        source: verify,
        target: nextDisasm,
        sourceHandle: null,
        targetHandle: null,
        data: { when: 'pass' },
      })
    }
  }

  return {
    nodes,
    edges,
    viewport: { x: 0, y: 0, zoom: 1 },
    settings: { outputRoot: '.jailbreak-workflow/runs/test/out', mode: 'subagent', runState: true },
  }
}

describe('大规模逆向图分析、编译、运行状态与复现性', () => {
  it('600 步含 100 个循环与分支的逆向工作流：分析、校验、编译快速完成且逐字节可复现', () => {
    const stages = 100
    const doc = buildLargeReverseWorkflow(stages)
    const payloadPaths = new Map<string, string>()
    for (const node of doc.nodes) {
      if (node.type === NODE_TYPE) payloadPaths.set(node.id, `tasks/${node.id}.md`)
    }
    const facts: PlanFacts = {
      name: 'reverse-pipeline-600',
      cwd: '/workspace/re',
      document: doc,
      payloadPaths,
      answers: { 'in-00': 'x64', 'in-01': 'pe' },
    }

    const start = performance.now()
    const analysis = analyzeGraph(doc)
    const report = validateDocument(doc, { workflowName: facts.name, maxNodes: 2000 }, [], analysis)
    const compiled = buildPlan(facts, analysis, {
      problems: [...report.save, ...report.compile, ...report.warning, ...report.hint],
      runState: { instance: '20261209-010000-abcd' },
    })
    const fullText = buildFullText(facts, analysis)
    const tasks = buildTaskTexts(facts, analysis)
    const elapsed = performance.now() - start

    expect(analysis.nodeIds.length).toBe(stages * 6)
    expect(analysis.cycles.length).toBe(stages)
    expect(analysis.backEdges.size).toBe(stages)
    expect(report.canLoad).toBe(true)
    expect(report.canCompile).toBe(true)
    expect(compiled.problems).toEqual([])
    expect(compiled.plan.length).toBeGreaterThan(10_000)
    expect(fullText.length).toBeGreaterThan(compiled.plan.length)
    expect(tasks.size).toBe(stages * 6)
    // 600 步大图全套（分析 + 校验 + 派发计划 + 整卷 + 600 份任务正文）应在 3 秒内完成
    expect(elapsed).toBeLessThan(3000)

    // 逐字节复现性：同一图再次编译结果完全一致
    const analysis2 = analyzeGraph(doc)
    const compiled2 = buildPlan(facts, analysis2, {
      problems: [...report.save, ...report.compile, ...report.warning, ...report.hint],
      runState: { instance: '20261209-010000-abcd' },
    })
    const tasks2 = buildTaskTexts(facts, analysis2)
    expect(planIdOf(doc)).toBe(planIdOf(doc))
    expect(compiled2.plan).toBe(compiled.plan)
    expect(buildFullText(facts, analysis2)).toBe(fullText)
    for (const [id, text] of tasks) {
      expect(tasks2.get(id)).toBe(text)
    }

    // 节点与边顺序打乱（反转）后：图分析、计划和任务正文仍然逐字节一致
    const permuted: WorkflowDocument = {
      ...doc,
      nodes: [...doc.nodes].reverse(),
      edges: [...doc.edges].reverse(),
    }
    const permutedAnalysis = analyzeGraph(permuted)
    expect(permutedAnalysis.nodeIds).toEqual(analysis.nodeIds)
    expect(permutedAnalysis.batches).toEqual(analysis.batches)
    expect(permutedAnalysis.cycles).toEqual(analysis.cycles)
    const permutedFacts: PlanFacts = { ...facts, document: permuted }
    const permutedPlan = buildPlan(permutedFacts, permutedAnalysis, {
      runState: { instance: '20261209-010000-abcd' },
    })
    const basePlanNoWarn = buildPlan(facts, analysis, {
      runState: { instance: '20261209-010000-abcd' },
    })
    expect(permutedPlan.plan).toBe(basePlanNoWarn.plan)
  })

  it('600 步状态含 1500 条流水时 validateRunState 与 runCursor 保持线性耗时', () => {
    const doc = buildLargeReverseWorkflow(100)
    const analysis = analyzeGraph(doc)
    const facts = graphFacts(doc)
    const now = '2026-12-09T01:00:00+08:00'
    const state: RunState = initialRunState({
      instance: '20261209-010000-abcd',
      workflow: 'reverse-pipeline-600',
      plan: planIdOf(doc),
      graph: '/tmp/graph.json',
      mode: 'subagent',
      now,
      steps: facts.steps,
    })
    state.status = 'running'
    // 模拟前 50 阶段已完成、且各阶段多轮循环产生 1500 条流水
    for (let s = 0; s < 50; s += 1) {
      const tag = `s${String(s).padStart(3, '0')}`
      const steps = [
        `${tag}-disasm`,
        `${tag}-feat`,
        `${tag}-static`,
        `${tag}-merge`,
        `${tag}-verify`,
      ]
      for (const id of steps) {
        const verdict = id.endsWith('-feat')
          ? 'static'
          : id.endsWith('-verify')
            ? 'pass'
            : undefined
        state.nodes[id] = {
          status: 'done',
          round: 2,
          startedAt: now,
          finishedAt: now,
          ...(verdict === undefined ? {} : { verdict }),
        }
        for (let r = 1; r <= 3; r += 1) {
          state.log.push({ at: now, node: id, event: 'start', round: r })
          state.log.push({
            at: now,
            node: id,
            event: 'done',
            round: r,
            ...(verdict === undefined ? {} : { verdict }),
          })
        }
      }
    }
    expect(state.log.length).toBe(1500)

    const start = performance.now()
    const checked = validateRunState(state, facts, {
      instance: state.instance,
      workflow: state.workflow,
      plan: state.plan,
    })
    const cursor = runCursor(doc, checked.state as RunState, analysis)
    const elapsed = performance.now() - start

    expect(checked.issues).toEqual([])
    expect(checked.state).not.toBeNull()
    expect(cursor.next.some((step) => step.node === 's050-disasm')).toBe(true)
    expect(elapsed).toBeLessThan(1000)
  })

  it('resolveRowKeys 与逐行 rowKey 在 1000 条工作流与改名碰撞下结果完全一致', () => {
    const names = Array.from({ length: 1000 }, (_, i) => `wf-${String(i).padStart(4, '0')}`)
    const keys = new Map<string, string>()
    claimRowKey(keys, names, 'wf-0010', 'wf-renamed-a')
    claimRowKey(keys, names, 'wf-0500', 'wf-renamed-b')
    // 故意制造旧键重名碰撞场景
    names[10] = 'wf-renamed-a'
    names[20] = 'wf-0010'
    names[500] = 'wf-renamed-b'

    const start = performance.now()
    const linear = resolveRowKeys(keys, names)
    const elapsed = performance.now() - start

    expect(linear.length).toBe(names.length)
    for (let i = 0; i < names.length; i += 1) {
      expect(linear[i]).toBe(rowKey(keys, names, i))
    }
    expect(elapsed).toBeLessThan(200)
  })
})
