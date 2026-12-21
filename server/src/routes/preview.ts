/**
 * 试听路由
 *   POST   /api/v1/preview          生成/命中试听文件，返回播放 src
 *   GET    /api/v1/preview/files    试听目录文件列表
 *   DELETE /api/v1/preview/clear    清空试听目录
 * 播放流由 fastifyStatic 挂载在 /preview/ 提供（支持 Range 拖动）
 */
import type { FastifyInstance } from 'fastify'
import { previewManager } from '../core/preview/index.js'
import { isPlatform } from '../core/search/index.js'
import type { MusicInfo } from '../core/adapters/common.js'

interface PreviewBody {
  platform?: string
  musicInfo?: MusicInfo
}

export async function previewRoutes(app: FastifyInstance): Promise<void> {
  app.post<{ Body: PreviewBody }>('/api/v1/preview', async (req, reply) => {
    const { platform, musicInfo } = req.body ?? {}
    if (!platform || !isPlatform(platform)) return reply.code(400).send({ error: 'invalid platform' })
    if (!musicInfo || !musicInfo.songmid) return reply.code(400).send({ error: 'musicInfo (with songmid) is required' })
    try {
      const r = await previewManager.ensure(platform, musicInfo)
      return { src: r.src, cached: r.cached, size: r.size }
    } catch (err) {
      return reply.code(502).send({ error: `试听失败: ${(err as Error).message}` })
    }
  })

  app.get('/api/v1/preview/files', async () => {
    return { files: previewManager.list() }
  })

  app.delete('/api/v1/preview/clear', async () => {
    const removed = previewManager.clear()
    return { removed }
  })
}
