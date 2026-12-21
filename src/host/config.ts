/**
 * dsh-jailbreak-workflow — 配置面。
 *
 * 五个键，默认值全部写在 schema 里（**不硬编码在代码里**）。字段类型是
 * `Volatile`：设置表单投影的正是这些字段，写入落进当前 profile 的 Cordis patch，
 * 运行中的插件读的是**活引用**——一次配置写入就地更新它，不重挂插件。
 *
 * 部署相关的取值一律走这里：`dataDir`（数据根）、`maxNodes`、`maxResultBytes`
 * （单次返回字节上限）、`saveDebounceMs`、`installSkill`。
 *
 * @module @minglink/dsh-jailbreak-workflow/host/config
 */

import type { Volatile } from '@deepseek-ai/cordis'
import { dshHomePath } from '@deepseek-ai/dsh-home-paths'
import z from '@deepseek-ai/schemastery'

/** 设置命名空间——同一个 kebab-case 串也是 locale 的 NS。 */
export const WORKFLOW_SETTINGS_NS = 'jailbreak-workflow'

/** 插件在 profile 里的那一行的 id（`cordis.patch.yml` 的 `insert.id`）。 */
export { WORKFLOW_ROW_ID } from '../shared/wire.ts'

/** 解析后的活配置。 */
export interface WorkflowSettings {
  /** 数据根目录。`workflows/`、`templates/` 与 `.dispatch/` 都在它下面。 */
  dataDir: Volatile<string>
  /** 画布改动落盘的防抖毫秒数。**拖动过程中不写盘，指针停稳后才写一次。** */
  saveDebounceMs: Volatile<number>
  /** 单图节点数上限。超出：落盘允许、自动布局不跑、**编译挡住**。 */
  maxNodes: Volatile<number>
  /** 单次工具 / RPC 返回的字节上限。超限**报错而不截断**。 */
  maxResultBytes: Volatile<number>
  /** 是否随插件注册按需 skill `workflow-authoring`（设计图）、`workflow-run-state`（运行状态）与 `workflow-board`（看板）。 */
  installSkill: Volatile<boolean>
  /** 启动时是否自动检查插件新版本与官方工作流库更新（6 小时缓存，离线静默降级）。 */
  checkUpdates: Volatile<boolean>
}

/**
 * 运行期 schema。字段一律 `volatile()`（只有这类字段设置表单才能编辑），
 * 并且都带**约束**——配错了要响亮失败，不要静默取一个坏值。
 */
export const Config = z.object({
  dataDir: z.string().default(dshHomePath('jailbreak-workflow')).volatile(),
  saveDebounceMs: z.number().min(0).default(400).volatile(),
  maxNodes: z.number().min(1).default(2500).volatile(),
  maxResultBytes: z.number().min(1024).default(262_144).volatile(),
  installSkill: z.boolean().default(true).volatile(),
  checkUpdates: z.boolean().default(true).volatile(),
})

/** 六个键的名字（测试与文档用，避免两处各写一遍）。 */
export const CONFIG_KEYS = [
  'dataDir',
  'saveDebounceMs',
  'maxNodes',
  'maxResultBytes',
  'installSkill',
  'checkUpdates',
] as const
