import { randomUUID } from 'node:crypto'
import { mkdir, readdir, rename, rmdir, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

/** 只在操作系统明确报告进程不存在时接管，权限不足不能算进程已退出。 */
export function ownerExited(pid: number) {
  if (!Number.isSafeInteger(pid) || pid <= 0) return false
  try {
    process.kill(pid, 0)
    return false
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'ESRCH'
  }
}

async function release(dir: string, marker: string) {
  await unlink(join(dir, marker)).catch(() => {})
  // 旧持有者只能删除自己的标记。若目录已被其他进程占用，rmdir 不会删除非空目录。
  await rmdir(dir).catch(() => {})
}

/** 先放进程标记再原子改名。进程被强制关闭后，另一个窗口也可以安全恢复写入。 */
export async function acquireLock(home: string, name: 'accounts' | 'instances') {
  const marker = `${process.pid}-${randomUUID()}`
  const temp = join(home, marker)
  const lock = join(home, `${name}.lock`)
  await mkdir(temp, { mode: 0o700 })
  try {
    await writeFile(join(temp, marker), '', { mode: 0o600 })
    for (let attempt = 0; ; attempt++) {
      try {
        await rename(temp, lock)
        return () => release(lock, marker)
      } catch (e) {
        const code = (e as NodeJS.ErrnoException).code
        if (!code || !['EEXIST', 'ENOTEMPTY', 'EPERM', 'EACCES'].includes(code)) throw e
        if (attempt >= 200)
          throw new Error(
            name === 'accounts' ? '账号正在更新，请稍后重试。' : '实例正在更新，请稍后重试。',
          )
        const owners = await readdir(lock).catch(() => undefined)
        if (owners?.length === 0) await rmdir(lock).catch(() => {})
        const owner = owners?.[0]
        if (owner && /^\d+-[0-9a-f-]{36}$/u.test(owner) && ownerExited(Number(owner.split('-')[0])))
          await release(lock, owner)
        await delay(Math.min(100, 8 + attempt * 5))
      }
    }
  } catch (error) {
    await release(temp, marker)
    throw error
  }
}
