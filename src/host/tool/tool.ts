/**
 * dsh-jailbreak-workflow — DeepSeek Harness 工具注册壳（`jailbreak_workflow`）。
 *
 * 纯宿主无关的 17 个 action 实现位于 `./handler.ts`，本文件仅负责将其注册到 DSH `ctx.tools`。
 * @module @minglink/dsh-jailbreak-workflow/host/tool/tool
 */

import type { Context } from '@deepseek-ai/cordis'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { TOOL_NAME } from '../../shared/types.ts'
import {
  createWorkflowToolHandler,
  DESCRIPTION,
  PARAMETERS,
  renderError,
  renderSuccess,
  type ToolDeps,
  type ToolErrorValue,
} from './handler.ts'

export {
  type AnswerArgs,
  createWorkflowToolHandler,
  DESCRIPTION,
  type InputArgs,
  type JsonValue,
  type MemoryArgs,
  type NodePatchArgs,
  PARAMETERS,
  type ResourceArgs,
  renderError,
  renderSuccess,
  type TextBlock,
  type ToolDeps,
  type ToolErrorValue,
  type ToolExecView,
  type WorkflowToolArgs,
} from './handler.ts'

/**
 * 注册那唯一的工具。
 * @param ctx - 插件上下文（`tools` 已就绪）。
 * @param deps - 仓储与两个活配置。
 * @returns 注销器。
 */
export function registerWorkflowTool(ctx: Context, deps: ToolDeps): () => void {
  return ctx.tools.register(
    defineTool({
      name: TOOL_NAME,
      description: DESCRIPTION,
      parameters: PARAMETERS,
      output: {
        schema: { type: 'json' },
        render: (_args, value) => {
          const text =
            typeof value === 'object' && value !== null && 'error' in value
              ? renderError(value as ToolErrorValue)
              : renderSuccess(value)
          return [text]
        },
      },
      execute: createWorkflowToolHandler(deps),
    }),
  )
}
