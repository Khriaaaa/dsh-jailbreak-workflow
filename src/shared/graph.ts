/**
 * dsh-jailbreak-workflow — 图的语义分析：环、回边、执行批次、出边形态。
 *
 * 允许成环之后，编译器最要紧的四件事都在这里一次算清：
 * - **环 = 强连通分量**（SCC）。一个 SCC 就是一个循环体。
 * - **回边**＝在 SCC 内做一次 DFS，**指向当前 DFS 栈上祖先**的那条边（自环也算）。
 *   起点取该 SCC 的**入口节点**——被环外入边指向的那个；没有环外入边时按语义挑最像起点的
 *   （第一轮就跑得起来、是被条件线跳回来的），并列再取 `id` 最小者（见 `loopStart`）。
 *   一个 SCC **至少**有一条回边；简单环恰好一条，多环交叠的 SCC 可以有多条。
 * - **回边不计入汇合与批次推导**（它不是"要等它"，而是"再触发一次"）。前向边照常计入前置。
 * - **执行批次**＝在"去掉回边之后的 DAG"上做最长路径分层。
 *
 * 全篇的序一律是 **`id` 的码位序**（不是 `localeCompare`，也不是文件里的数组序）。
 *
 * 纯函数，不碰磁盘、不 import DSH 包。
 * @module @minglink/dsh-jailbreak-workflow/shared/graph
 */

import { idKey, isStep } from './model.ts'
import { resourceGraph } from './resources.ts'
import type {
  CycleGroup,
  EdgeShape,
  ExecutionBatch,
  WorkflowDocument,
  WorkflowEdge,
} from './types.ts'

/** 按**码位序**比较两个字符串（`localeCompare` 会随 locale 变，不能用）。 */
export function compareByCodepoint(a: string, b: string): number {
  if (a === b) return 0
  let i = 0
  let j = 0
  const lenA = a.length
  const lenB = b.length
  while (i < lenA && j < lenB) {
    const ca = a.codePointAt(i) as number
    const cb = b.codePointAt(j) as number
    if (ca !== cb) return ca - cb
    i += ca > 0xffff ? 2 : 1
    j += cb > 0xffff ? 2 : 1
  }
  return i < lenA ? 1 : j < lenB ? -1 : 0
}

/** 排序助手：按 `id` 码位序升序。 */
export function byId(a: string, b: string): number {
  return compareByCodepoint(a, b)
}

export interface GraphAnalysis {
  /** 全部**步骤** id，按 `id` 码位序（文件节点不在其中）。 */
  nodeIds: string[]
  /** 边 id → 边。 */
  edgesById: Map<string, WorkflowEdge>
  /** 节点 id → 出边形态。 */
  shapes: Map<string, EdgeShape>
  /** 回边 id 集合。 */
  backEdges: Set<string>
  /** 循环体（SCC）列表，按入口 id 码位序。 */
  cycles: CycleGroup[]
  /** 执行批次，按批次序。 */
  batches: ExecutionBatch[]
  /** 节点 id → 前置 id（**含回边**），按 `id` 码位序。 */
  predecessors: Map<string, string[]>
  /** 节点 id → 后继 id，按 `id` 码位序。 */
  successors: Map<string, string[]>
  /** 图内是否有边指向不存在的节点（悬空 edge ⇒ 保存级）。 */
  danglingEdges: WorkflowEdge[]
}

/** 判形态：单条 = 顺序；全无条件 = 并行扇出；全有条件 = 状态分支；混用 = 歧义。 */
export function classifyShape(outgoing: readonly WorkflowEdge[]): EdgeShape {
  if (outgoing.length <= 1) return 'sequence'
  const conditional = outgoing.filter((edge) => {
    const when = edge.data?.when
    return when !== undefined && when !== ''
  }).length
  if (conditional === 0) return 'fanout'
  if (conditional === outgoing.length) return 'branch'
  return 'mixed'
}

/** 一条边的条件值；缺省与空串都当"无条件"。 */
export function edgeWhen(edge: WorkflowEdge): string | undefined {
  const when = edge.data?.when
  return when === undefined || when === '' ? undefined : when
}

/**
 * 分析整张图。对**悬空 edge**（端点不存在）不抛错——它由校验层判保存级，
 * 这里把这类边收进 `danglingEdges` 并从拓扑计算里排除，好让上层能同时报出
 * "图坏了"与"坏在哪"，而不是在分析阶段就崩掉。
 */
export function analyzeGraph(document: WorkflowDocument): GraphAnalysis {
  // 执行次序只看步骤与步骤之间的线；文件节点和读写线不参与环、批次与前置。
  const steps = document.nodes.filter(isStep)
  const nodeIds = steps.map((node) => node.id).sort(byId)
  const known = new Set(document.nodes.map((node) => idKey(node.id)))
  const keyToId = new Map<string, string>()
  for (const id of nodeIds) {
    const key = idKey(id)
    if (!keyToId.has(key)) keyToId.set(key, id)
  }

  const edgesById = new Map<string, WorkflowEdge>()
  const danglingEdges: WorkflowEdge[] = []
  const liveEdges: WorkflowEdge[] = []
  for (const edge of document.edges) {
    edgesById.set(edge.id, edge)
    const srcKey = idKey(edge.source)
    const tgtKey = idKey(edge.target)
    if (!known.has(srcKey) || !known.has(tgtKey)) {
      danglingEdges.push(edge)
    }
    if (keyToId.has(srcKey) && keyToId.has(tgtKey)) {
      liveEdges.push(edge)
    }
  }

  const outMap = new Map<string, WorkflowEdge[]>()
  const inMap = new Map<string, WorkflowEdge[]>()
  for (const id of nodeIds) {
    outMap.set(id, [])
    inMap.set(id, [])
  }
  for (const edge of liveEdges) {
    outMap.get(resolveKey(keyToId, edge.source))?.push(edge)
    inMap.get(resolveKey(keyToId, edge.target))?.push(edge)
  }

  const shapes = new Map<string, EdgeShape>()
  for (const id of nodeIds) shapes.set(id, classifyShape(outMap.get(id) ?? []))

  const sccs = stronglyConnected(nodeIds, keyToId, outMap)
  const backEdges = new Set<string>()
  const cycles: CycleGroup[] = []
  let produced: Map<string, Set<string>> | null = null

  for (const members of sccs) {
    const set = new Set(members)
    const isSelfLoop =
      members.length === 1 &&
      (outMap.get(members[0] ?? '') ?? []).some((e) => set.has(resolveKey(keyToId, e.target)))
    if (members.length === 1 && !isSelfLoop) continue

    // SCC 的入口：被环外入边指向的节点；没有则挑最像起点的那个（见 loopStart）。
    let entry = members.find((id) =>
      (inMap.get(id) ?? []).some((edge) => !set.has(resolveKey(keyToId, edge.source))),
    )
    if (entry === undefined) {
      if (produced === null) produced = producersRead(document, keyToId)
      entry = loopStart(members, set, inMap, keyToId, produced)
    }
    if (entry === undefined) continue

    const back = findBackEdges(entry, set, keyToId, outMap)
    for (const id of back) backEdges.add(id)
    const exits: string[] = []
    for (const id of members) {
      for (const edge of outMap.get(id) ?? []) {
        if (!set.has(resolveKey(keyToId, edge.target)) && edgeWhen(edge) !== undefined) {
          exits.push(edge.id)
        }
      }
    }
    exits.sort(byId)
    cycles.push({
      nodes: members,
      backEdges: [...back].sort(byId),
      entry,
      exits,
    })
  }
  cycles.sort((a, b) => byId(a.entry, b.entry))

  const predecessors = new Map<string, string[]>()
  const successors = new Map<string, string[]>()
  for (const id of nodeIds) {
    predecessors.set(
      id,
      (inMap.get(id) ?? []).map((edge) => resolveKey(keyToId, edge.source)).sort(byId),
    )
    successors.set(
      id,
      (outMap.get(id) ?? []).map((edge) => resolveKey(keyToId, edge.target)).sort(byId),
    )
  }

  return {
    nodeIds,
    edgesById,
    shapes,
    backEdges,
    cycles,
    batches: layerIntoBatches(nodeIds, keyToId, outMap, inMap, backEdges),
    predecessors,
    successors,
    danglingEdges,
  }
}

/** 把边端点映射回**原样大小写的规范 id**（图内大小写不敏感唯一，但显示要一致）。 */
function resolveKey(keyToId: ReadonlyMap<string, string>, raw: string): string {
  return keyToId.get(idKey(raw)) ?? raw
}

/** 每个步骤读的资源是哪些步骤整份产出的（在原文件上更新的不算：那份东西本来就在）。 */
function producersRead(
  document: WorkflowDocument,
  keyToId: ReadonlyMap<string, string>,
): Map<string, Set<string>> {
  const result = new Map<string, Set<string>>()
  for (const info of resourceGraph(document).values()) {
    const producers = info.writers
      .filter((writer) => !writer.update)
      .map((writer) => resolveKey(keyToId, writer.id))
    if (producers.length === 0) continue
    for (const reader of info.readers) {
      const key = resolveKey(keyToId, reader)
      let set = result.get(key)
      if (set === undefined) {
        set = new Set<string>()
        result.set(key, set)
      }
      for (const producer of producers) set.add(producer)
    }
  }
  return result
}

/**
 * 整个循环体没有环外入边（整张图就是一个环）时，挑哪个当起点。按 `id` 取会让版面和计划都从
 * 环的半中间开始（比如从「上线」开始而不是从「侦察」开始），所以按语义挑：
 * 1. **第一轮就跑得起来**：它读的资源没有一份要等环里别的步骤先产出（否则第一轮时还不存在）；
 * 2. **是被跳回来的**：环里指向它的线全都带条件（「未通过 → 回到这里」），而不是顺着走下来的；
 * 两条都满足的优先，其次满足第一条的，再次满足第二条的；仍然并列就取 `id` 最小者。
 */
function loopStart(
  members: readonly string[],
  set: ReadonlySet<string>,
  inMap: Map<string, WorkflowEdge[]>,
  keyToId: ReadonlyMap<string, string>,
  produced: Map<string, Set<string>>,
): string | undefined {
  const ready = (id: string): boolean => {
    const producers = produced.get(id)
    if (producers === undefined) return true
    for (const producer of producers) {
      if (producer !== id && set.has(producer)) return false
    }
    return true
  }
  const jumpedTo = (id: string): boolean =>
    (inMap.get(id) ?? [])
      .filter((edge) => set.has(resolveKey(keyToId, edge.source)))
      .every((edge) => edgeWhen(edge) !== undefined)
  return (
    members.find((id) => ready(id) && jumpedTo(id)) ??
    members.find(ready) ??
    members.find(jumpedTo) ??
    members[0]
  )
}

/**
 * 执行批次：去掉回边之后做最长路径分层。
 * 同一批次内按 `id` 码位序；层内顺序不影响"全部都会走"的语义。
 */
function layerIntoBatches(
  nodeIds: readonly string[],
  keyToId: ReadonlyMap<string, string>,
  outMap: Map<string, WorkflowEdge[]>,
  inMap: Map<string, WorkflowEdge[]>,
  backEdges: ReadonlySet<string>,
): ExecutionBatch[] {
  const forwardOut = new Map<string, string[]>()
  const indegree = new Map<string, number>()
  for (const id of nodeIds) {
    forwardOut.set(id, [])
    indegree.set(id, 0)
  }
  for (const id of nodeIds) {
    const list = forwardOut.get(id)
    if (list === undefined) continue
    for (const edge of outMap.get(id) ?? []) {
      if (backEdges.has(edge.id)) continue
      list.push(resolveKey(keyToId, edge.target))
    }
    list.sort(byId)
  }
  // 按非回边入边计入度，确保与 inMap 一致。
  for (const id of nodeIds) {
    let forwardIn = 0
    for (const edge of inMap.get(id) ?? []) {
      if (!backEdges.has(edge.id)) forwardIn += 1
    }
    indegree.set(id, forwardIn)
  }

  const depth = new Map<string, number>()
  const queue: string[] = []
  for (const id of nodeIds) {
    if ((indegree.get(id) ?? 0) === 0) {
      queue.push(id)
      depth.set(id, 0)
    }
  }
  const pending = new Map(indegree)
  let head = 0
  while (head < queue.length) {
    const id = queue[head]
    head += 1
    if (id === undefined) break
    const nextDepth = (depth.get(id) ?? 0) + 1
    for (const target of forwardOut.get(id) ?? []) {
      const prev = depth.get(target) ?? 0
      if (nextDepth > prev) depth.set(target, nextDepth)
      const left = (pending.get(target) ?? 0) - 1
      pending.set(target, left)
      if (left <= 0) queue.push(target)
    }
  }

  let maxDepth = 0
  for (const id of nodeIds) {
    const d = depth.get(id) ?? 0
    if (d > maxDepth) maxDepth = d
  }
  const buckets: string[][] = Array.from({ length: maxDepth + 1 }, () => [])
  // `nodeIds` 已按码位序排列，按序分桶即保持每批内码位序。
  for (const id of nodeIds) {
    buckets[depth.get(id) ?? 0]?.push(id)
  }
  const batches: ExecutionBatch[] = []
  for (const nodes of buckets) {
    if (nodes.length > 0) batches.push({ nodes })
  }
  return batches
}

/** 迭代版 Tarjan——避免深图上递归爆栈。返回的每个分量内部按 `id` 码位序。 */
function stronglyConnected(
  nodeIds: readonly string[],
  keyToId: ReadonlyMap<string, string>,
  outMap: Map<string, WorkflowEdge[]>,
): string[][] {
  const index = new Map<string, number>()
  const low = new Map<string, number>()
  const onStack = new Set<string>()
  const stack: string[] = []
  const result: string[][] = []
  let counter = 0

  // 预先按码位序建好邻接表，避免 DFS 每步重复映射与排序。
  const adj = new Map<string, string[]>()
  for (const id of nodeIds) {
    adj.set(id, (outMap.get(id) ?? []).map((edge) => resolveKey(keyToId, edge.target)).sort(byId))
  }

  for (const root of nodeIds) {
    if (index.has(root)) continue
    // 显式栈：每帧记录节点与它的邻居游标。
    const frames: Array<{ id: string; next: number }> = [{ id: root, next: 0 }]
    index.set(root, counter)
    low.set(root, counter)
    counter += 1
    stack.push(root)
    onStack.add(root)

    while (frames.length > 0) {
      const frame = frames[frames.length - 1]
      if (frame === undefined) break
      const neighbours = adj.get(frame.id) ?? []
      if (frame.next < neighbours.length) {
        const target = neighbours[frame.next]
        frame.next += 1
        if (target === undefined) continue
        if (!index.has(target)) {
          index.set(target, counter)
          low.set(target, counter)
          counter += 1
          stack.push(target)
          onStack.add(target)
          frames.push({ id: target, next: 0 })
        } else if (onStack.has(target)) {
          low.set(frame.id, Math.min(low.get(frame.id) ?? 0, index.get(target) ?? 0))
        }
        continue
      }
      frames.pop()
      const parent = frames[frames.length - 1]
      if (parent !== undefined) {
        low.set(parent.id, Math.min(low.get(parent.id) ?? 0, low.get(frame.id) ?? 0))
      }
      if (low.get(frame.id) === index.get(frame.id)) {
        const component: string[] = []
        for (;;) {
          const popped = stack.pop()
          if (popped === undefined) break
          onStack.delete(popped)
          component.push(popped)
          if (popped === frame.id) break
        }
        result.push(component.sort(byId))
      }
    }
  }
  return result
}

/**
 * 在 SCC 内做一次迭代 DFS，收集**指向当前 DFS 栈上祖先**的边——即回边。
 * 起点是入口节点；自环（指向自己）也算。
 */
function findBackEdges(
  entry: string,
  members: ReadonlySet<string>,
  keyToId: ReadonlyMap<string, string>,
  outMap: Map<string, WorkflowEdge[]>,
): Set<string> {
  const back = new Set<string>()
  const onPath = new Set<string>()
  const visited = new Set<string>()

  const walk = (start: string): void => {
    visited.add(start)
    onPath.add(start)
    const frames: Array<{ id: string; outgoing: WorkflowEdge[]; next: number }> = [
      {
        id: start,
        outgoing: [...(outMap.get(start) ?? [])].sort((a, b) => byId(a.id, b.id)),
        next: 0,
      },
    ]
    while (frames.length > 0) {
      const frame = frames[frames.length - 1]
      if (frame === undefined) break
      if (frame.next < frame.outgoing.length) {
        const edge = frame.outgoing[frame.next]
        frame.next += 1
        if (edge === undefined) continue
        const target = resolveKey(keyToId, edge.target)
        if (!members.has(target)) continue
        if (onPath.has(target)) {
          back.add(edge.id)
          continue
        }
        if (!visited.has(target)) {
          visited.add(target)
          onPath.add(target)
          frames.push({
            id: target,
            outgoing: [...(outMap.get(target) ?? [])].sort((a, b) => byId(a.id, b.id)),
            next: 0,
          })
        }
        continue
      }
      frames.pop()
      onPath.delete(frame.id)
    }
  }

  walk(entry)
  // SCC 内从入口不可达的节点（理论上不该有，稳妥起见补扫）。
  for (const id of members) if (!visited.has(id)) walk(id)
  return back
}

/** 一个循环体是否**没有出口**（环上没有任何指向环外的条件边）——警告级。 */
export function cycleHasNoExit(cycle: CycleGroup): boolean {
  return cycle.exits.length === 0
}
