/**
 * dsh-jailbreak-workflow — 自动检查更新与官方工作流包一键同步（客户端状态）。
 *
 * 挂在工作流视图根上，启动时静默走一次缓存优先检查（6h TTL，离线静默不报错）；
 * 供顶栏红点、设置页「版本与更新」卡片以及工作流页「官方工作流库」共用。
 *
 * @module @minglink/dsh-jailbreak-workflow/client/app/useUpdates
 */

import { useCallback, useEffect, useState } from 'react'
import type { UpdateCheckResult, UpdateInstallPackResponse } from '../../shared/update.ts'
import { errorMessage, type WorkflowRpc } from '../rpc.ts'

export interface UpdatesState {
  data: UpdateCheckResult | null
  checking: boolean
  error: string | null
  /** 正在校验并安装的官方包名；空闲时为 `null`。 */
  installing: string | null
  /** 插件有新版 OR 至少一套已装官方包有新版。 */
  hasUpdates: boolean
  /** 有新版的官方包数量（只算本地已装且远端更新的）。 */
  updatablePackCount: number
  check(force?: boolean): Promise<UpdateCheckResult | null>
  installPack(name: string, overwriteSkills?: boolean): Promise<UpdateInstallPackResponse>
}

export function useUpdates(rpc: WorkflowRpc): UpdatesState {
  const [data, setData] = useState<UpdateCheckResult | null>(null)
  const [checking, setChecking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [installing, setInstalling] = useState<string | null>(null)

  const check = useCallback(
    async (force = false): Promise<UpdateCheckResult | null> => {
      setChecking(true)
      setError(null)
      try {
        const result = await rpc.call('update/check', force ? { force: true } : {})
        setData(result)
        return result
      } catch (caught) {
        setError(errorMessage(caught))
        return null
      } finally {
        setChecking(false)
      }
    },
    [rpc],
  )

  useEffect(() => {
    let live = true
    rpc
      .call('update/check', {})
      .then((result) => {
        if (live) setData(result)
      })
      .catch(() => {
        // 首次静默检查失败不打扰用户；手动点「立即检查」时再显示错误。
      })
    return () => {
      live = false
    }
  }, [rpc])

  const installPack = useCallback(
    async (name: string, overwriteSkills = false): Promise<UpdateInstallPackResponse> => {
      setInstalling(name)
      setError(null)
      try {
        const res = await rpc.call('update/installPack', {
          name,
          ...(overwriteSkills ? { overwriteSkills: true } : {}),
        })
        // 安装完成后静默刷新一次本地版本状态（走本地比对，不强刷远端限额）。
        const refreshed = await rpc.call('update/check', {}).catch(() => null)
        if (refreshed !== null) setData(refreshed)
        return res
      } catch (caught) {
        const message = errorMessage(caught)
        setError(message)
        throw caught
      } finally {
        setInstalling(null)
      }
    },
    [rpc],
  )

  const updatablePackCount = data?.updatablePackCount ?? 0
  const hasUpdates = (data?.plugin?.updateAvailable ?? false) || updatablePackCount > 0

  return {
    data,
    checking,
    error,
    installing,
    hasUpdates,
    updatablePackCount,
    check,
    installPack,
  }
}
