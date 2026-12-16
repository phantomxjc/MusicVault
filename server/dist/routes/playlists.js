import { playlistStore } from '../core/db/playlists.js';
import { downloadQueue } from '../core/download/queue.js';
import { isPlatform, ALL_PLATFORMS } from '../core/search/index.js';
const VALID_QUALITIES = ['flac24bit', 'flac', '320k', '128k'];
export async function playlistRoutes(app) {
    app.get('/api/v1/playlists', async () => {
        return { playlists: playlistStore.list() };
    });
    app.post('/api/v1/playlists', async (req, reply) => {
        const { name, description } = req.body ?? {};
        if (!name || !name.trim())
            return reply.code(400).send({ error: 'name is required' });
        const row = playlistStore.create(name.trim(), description ?? '');
        return reply.code(201).send(row);
    });
    app.get('/api/v1/playlists/:id', async (req, reply) => {
        const p = playlistStore.get(req.params.id);
        if (!p)
            return reply.code(404).send({ error: 'playlist not found' });
        const items = playlistStore.items(req.params.id).map((it) => ({
            id: it.id,
            platform: it.platform,
            songmid: it.songmid,
            name: it.name,
            singer: it.singer,
            album: it.album,
            musicInfo: JSON.parse(it.music_info),
        }));
        return { ...p, items };
    });
    app.patch('/api/v1/playlists/:id', async (req, reply) => {
        const { name, description } = req.body ?? {};
        if (!name || !name.trim())
            return reply.code(400).send({ error: 'name is required' });
        const ok = playlistStore.rename(req.params.id, name.trim(), description);
        if (!ok)
            return reply.code(404).send({ error: 'playlist not found' });
        return { id: req.params.id, name: name.trim() };
    });
    app.delete('/api/v1/playlists/:id', async (req, reply) => {
        const ok = playlistStore.remove(req.params.id);
        if (!ok)
            return reply.code(404).send({ error: 'playlist not found' });
        return { id: req.params.id, deleted: true };
    });
    app.post('/api/v1/playlists/:id/items', async (req, reply) => {
        const { platform, musicInfo } = req.body ?? {};
        if (!playlistStore.get(req.params.id))
            return reply.code(404).send({ error: 'playlist not found' });
        if (!platform || !isPlatform(platform))
            return reply.code(400).send({ error: 'invalid platform', valid: ALL_PLATFORMS });
        if (!musicInfo || !musicInfo.songmid || !musicInfo.name)
            return reply.code(400).send({ error: 'musicInfo (with songmid & name) is required' });
        const added = playlistStore.addItem(req.params.id, platform, musicInfo);
        return reply.code(added ? 201 : 200).send({ added, message: added ? '已添加' : '歌曲已存在' });
    });
    app.delete('/api/v1/playlists/:id/items/:itemId', async (req, reply) => {
        const ok = playlistStore.removeItem(req.params.id, req.params.itemId);
        if (!ok)
            return reply.code(404).send({ error: 'item not found' });
        return { id: req.params.itemId, deleted: true };
    });
    // 整单批量下载：把歌单里所有歌曲入队
    app.post('/api/v1/playlists/:id/download', async (req, reply) => {
        if (!playlistStore.get(req.params.id))
            return reply.code(404).send({ error: 'playlist not found' });
        const quality = req.body?.quality ?? 'flac';
        if (!VALID_QUALITIES.includes(quality))
            return reply.code(400).send({ error: 'invalid quality', valid: VALID_QUALITIES });
        const items = playlistStore.items(req.params.id);
        if (!items.length)
            return reply.code(400).send({ error: 'playlist is empty' });
        const accepted = [];
        for (const it of items) {
            const musicInfo = JSON.parse(it.music_info);
            if (!isPlatform(it.platform))
                continue;
            const id = downloadQueue.enqueue({ platform: it.platform, musicInfo, quality });
            accepted.push({ id, name: it.name });
        }
        return reply.code(201).send({ acceptedCount: accepted.length, accepted });
    });
}
//# sourceMappingURL=playlists.js.map