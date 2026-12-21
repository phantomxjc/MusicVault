/**
 * 试听管理 — 下载最低音质到独立目录，本地播放，到期自动清理。
 *
 * 设计要点：
 *  - 复用 orchestrator.resolveUrl 拿真实播放 URL（与下载同一套音源解析）
 *  - 只落文件，不写 taskStore（不污染「已下载」统计 / 「最近入库」）
 *  - 文件名 platform_songmid，便于去重（1 小时内再点同一首直接复用）
 *  - 清理以文件 mtime 为准：启动扫一次 + 定时器 + 手动清空，三条路都基于 mtime
 */
import fs from 'node:fs'
import path from 'node:path'
import { pipeline } from 'node:stream/promises'
import needle from 'needle'
import { config } from '../config.js'
import { logger } from '../logger.js'
import { orchestrator } from '../orchestrator/index.js'
import type { MusicInfo } from '../adapters/common.js'

export interface PreviewFile {
  file: string
  name: string
  singer: string
  size: number
  createdAt: number
  ttlLeftSeconds: number
}

function previewDir(): string {
  const dir = config.preview?.dir ?? path.resolve(process.cwd(), 'data/preview')
  fs.mkdirSync(dir, { recursive: true })
  return dir
}

function safeKey(s: string | number): string {
  return String(s).replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 40)
}

function buildPath(platform: string, songmid: string | number): string {
  // 用 id 而非歌名命名：规避中文/特殊字符，且便于去重
  return path.join(previewDir(), `${safeKey(platform)}_${safeKey(songmid)}.mp3`)
}

async function streamToFile(url: string, dest: string): Promise<void> {
  const stream = needle.get(url, { response_timeout: 30_000, read_timeout: 60_000, follow_max: 5 })
  stream.on('header', (statusCode: number) => {
    if (statusCode >= 400) stream.emit('error', new Error(`HTTP ${statusCode}`))
  })
  await pipeline(stream, fs.createWriteStream(dest))
}

export const previewManager = {
  /** 列出当前试听文件（供前端试听目录卡片） */
  list(): PreviewFile[] {
    const dir = previewDir()
    const ttl = (config.preview?.ttlSeconds ?? 3600) * 1000
    const now = Date.now()
    return fs.readdirSync(dir)
      .filter((f) => f.endsWith('.mp3'))
      .map((f) => {
        const full = path.join(dir, f)
        const st = fs.statSync(full)
        const age = now - st.mtimeMs
        return {
          file: f,
          name: f,
          singer: '',
          size: st.size,
          createdAt: st.mtimeMs,
          ttlLeftSeconds: Math.max(0, Math.ceil((ttl - age) / 1000)),
        }
      })
      .sort((a, b) => b.createdAt - a.createdAt)
  },

  /** 按 mtime 清理过期文件。返回删除数量 */
  sweep(): number {
    const dir = previewDir()
    const ttl = (config.preview?.ttlSeconds ?? 3600) * 1000
    const now = Date.now()
    let removed = 0
    for (const f of fs.readdirSync(dir)) {
      if (!f.endsWith('.mp3')) continue
      const full = path.join(dir, f)
      try {
        if (now - fs.statSync(full).mtimeMs > ttl) {
          fs.unlinkSync(full)
          removed++
        }
      } catch { /* 文件可能正被读写，跳过 */ }
    }
    if (removed) logger.info({ removed }, '[preview] swept expired files')
    return removed
  },

  /** 手动清空全部试听文件 */
  clear(): number {
    const dir = previewDir()
    let removed = 0
    for (const f of fs.readdirSync(dir)) {
      if (!f.endsWith('.mp3')) continue
      try { fs.unlinkSync(path.join(dir, f)); removed++ } catch { /* ignore */ }
    }
    logger.info({ removed }, '[preview] cleared all')
    return removed
  },

  /**
   * 确保试听文件存在：命中缓存则直接返回；否则解析 URL 并下载。
   * 返回相对播放路径 /preview/<file>，前端直接用 <audio src> 播放。
   */
  async ensure(platform: string, musicInfo: MusicInfo): Promise<{ src: string; cached: boolean; size: number }> {
    const songmid = musicInfo.songmid || `${musicInfo.name}_${musicInfo.singer}`
    const file = `${safeKey(platform)}_${safeKey(songmid)}.mp3`
    const full = buildPath(platform, songmid)
    const ttl = (config.preview?.ttlSeconds ?? 3600) * 1000

    // 1) 命中未过期缓存 → 直接复用（去重 + 秒开）
    if (fs.existsSync(full)) {
      const age = Date.now() - fs.statSync(full).mtimeMs
      if (age <= ttl && fs.statSync(full).size > 0) {
        return { src: `/preview/${file}`, cached: true, size: fs.statSync(full).size }
      }
    }

    // 2) 解析 URL（复用下载编排器，固定最低音质）
    const quality = config.preview?.quality === '320k' ? '320k' : '128k'
    const { result } = await orchestrator.resolveUrl({
      platform,
      musicInfo,
      quality,
    })

    // 3) 下载到临时文件再改名，避免半截文件被当成缓存
    const tmp = `${full}.tmp-${Date.now()}`
    try {
      await streamToFile(result.url, tmp)
      const st = fs.statSync(tmp)
      if (st.size < 1024) throw new Error('试听文件内容过小')
      fs.renameSync(tmp, full)
      logger.info({ file, size: st.size, source: result.sourceId, quality: result.quality }, '[preview] downloaded')
      return { src: `/preview/${file}`, cached: false, size: st.size }
    } catch (err) {
      try { fs.unlinkSync(tmp) } catch { /* ignore */ }
      throw err
    }
  },

  /** 启动定时器：每 10 分钟扫一次 */
  startScheduler(): void {
    previewManager.sweep() // 启动即兜底清理（进程停止期间的残留）
    const timer = setInterval(() => previewManager.sweep(), 10 * 60 * 1000)
    timer.unref()
    logger.info('[preview] cleanup scheduler started (interval 10min)')
  },
}
