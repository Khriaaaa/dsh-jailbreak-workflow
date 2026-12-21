/**
 * dsh-jailbreak-workflow — 画布的后端路由。
 *
 * 一个 endpoint 一条精确 Fetch 路由，挂在共享 Connection 的 `/api` 通道上
 * （与生态里其它插件同一条路）。载波负责 Host/Origin + 浏览器会话策略，
 * 我们只解码标准 `client-request` 信封、分派、再按标准 `server-response` 回。
 *
 * 注册走 `ctx.inject(['connection'])` 的子上下文——这样**插件在没有 web 的 profile 里
 * 也能只带工具起来**（RPC 是画布专用，缺它不该让整个插件停摆）。
 *
 * 入参一律**从原始记录里逐字段读**（不做类型断言）；图文档走 `normalizeDocument`
 * 做形状归一，坏形状在这里就被挡成 `invalid_args`，不会渗进仓储。
 *
 * @module @minglink/dsh-jailbreak-workflow/host/rpc
 */

import type { Context } from '@deepseek-ai/cordis'
import {
  type ConnectionRpcResult,
  clientRequestSchema,
  RpcId,
} from '@deepseek-ai/dsh-client-connection'
import {
  endpointName,
  routePath,
  WORKFLOW_ENDPOINTS,
  type WorkflowEndpoint,
} from '../shared/wire.ts'
import { dispatch, fail, type RpcDeps } from './rpc.ts'

type RpcResult<T> = ConnectionRpcResult<T>

/**
 * 注册全部画布路由。
 * @param ctx - **已绑定 `connection`** 的子上下文。
 * @param deps - 仓储与数据根。
 */
export function registerWorkflowRpc(ctx: Context, deps: RpcDeps): void {
  for (const endpoint of WORKFLOW_ENDPOINTS) {
    ctx.effect(() => {
      const dispose = ctx.connection.fetch.register({
        path: routePath(endpoint),
        methods: ['POST'],
        requestBody: 'buffered',
        fetch: (request) => serve(deps, endpoint, request),
      })
      return () => {
        void dispose()
      }
    }, `jailbreak-workflow: ${endpoint} Fetch route`)
  }
}

/** 解码信封 → 分派 → 按标准形状作答。畸形流量给裸 HTTP 状态。 */
async function serve(
  deps: RpcDeps,
  endpoint: WorkflowEndpoint,
  request: Request,
): Promise<Response> {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return new Response('body is not JSON', { status: 400 })
  }
  const envelope = clientRequestSchema.safeParse(body)
  if (!envelope.success) return new Response('invalid client-request envelope', { status: 400 })
  const message = envelope.data
  const expected = endpointName(endpoint)
  if (message.method !== expected) {
    return respond(
      message.rpcId,
      fail(
        'bad-request',
        `method ${JSON.stringify(message.method)} does not match endpoint ${JSON.stringify(expected)}`,
      ),
    )
  }
  let result: RpcResult<unknown>
  try {
    result = await dispatch(deps, endpoint, message.payload)
  } catch (error) {
    result = fail('internal', error instanceof Error ? error.message : String(error))
  }
  return respond(message.rpcId, result)
}

function respond(rpcId: string, result: RpcResult<unknown>): Response {
  return Response.json({ type: 'server-response', rpcId: RpcId(rpcId), result })
}
