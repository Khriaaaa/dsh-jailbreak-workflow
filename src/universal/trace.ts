import type { ModelTrace } from '../shared/models.ts'

/** 桌面工具只返回当前结果、来源和统计，不复制用户输入、账号或连接配置。 */
export function desktopTrace(instance: string, trace: ModelTrace) {
  const { call, steps, ...meta } = trace
  return {
    instance,
    ...meta,
    calls: steps.length,
    current: steps.at(-1),
    call: call && {
      step: call.step,
      title: call.title,
      modelId: call.modelId,
      round: call.round,
      sources: call.sources,
      usage: call.usage,
      startedAt: call.startedAt,
      endedAt: call.endedAt,
      error: call.error,
      output: call.output,
    },
  }
}
