/**
 * dsh-jailbreak-workflow — 宿主侧磁盘 I/O 并发限流与 racy-stat 辅助。
 *
 * 上百到上千份工作流 / 运行实例同时扫描时，无界 `Promise.all` 在 Windows 上容易把文件句柄或
 * libuv 线程池打满（`EMFILE` / 抖动）；统一经 {@link mapLimit} 限流。
 *
 * 缓存复用以 `stat` 的 `(mtimeMs, size)` 为快路径，但 NTFS / APFS / ext4 在同一时间片内
 * 同字节数覆盖时 `mtimeMs` 与 `size` 可能都不变（即 git 的 racy-file 问题）：只有在文件修改
 * 超过 {@link RACY_WINDOW_MS} 后才直接信任 `stat`，窗口期内仍读内容核对哈希，兼顾零漏更与零重读。
 *
 * @module @minglink/dsh-jailbreak-workflow/host/store/concurrency
 */

import { createHash } from 'node:crypto'

/** 单次批处理允许同时在途的磁盘操作数（Windows 下兼顾吞吐与句柄安全）。 */
export const IO_CONCURRENCY = 24

/**
 * 刚改过的文件在此毫秒窗口内不单凭 `(mtimeMs, size)` 跳过读内容，防同 tick 同字节覆盖漏检。
 * 过了窗口再按 `stat` 命中跳过读盘。
 */
export const RACY_WINDOW_MS = 2000

/** 该时间戳是否已离开 racy 窗口，可以单凭 `(mtimeMs, size)` 判定内容未变。 */
export function isStatStable(mtimeMs: number, now: number = Date.now()): boolean {
  return Math.abs(now - mtimeMs) > RACY_WINDOW_MS
}

/** 同步计算 UTF-8 文本的 SHA-256 十六进制摘要（缓存比对用，避免常驻大段原文）。 */
export function sha256Text(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex')
}

/**
 * 有界并发映射：最多同时跑 `limit` 个异步任务，结果保持与输入相同的顺序。
 * 任一项抛错后不再派发后续项，并把该错误透传给调用方。
 */
export async function mapLimit<T, R>(
  items: readonly T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const total = items.length
  if (total === 0) return []
  const concurrency = Math.max(1, Math.min(limit, total))
  const results = new Array<R>(total)
  let next = 0
  let failed = false

  const run = async (): Promise<void> => {
    while (!failed) {
      const index = next
      if (index >= total) return
      next = index + 1
      try {
        results[index] = await worker(items[index] as T, index)
      } catch (error) {
        failed = true
        throw error
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => run()))
  return results
}
