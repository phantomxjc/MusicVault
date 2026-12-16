import { getKwLyric } from './kw/lyric.js';
import { getKwPic } from './kw/pic.js';
import { getKgLyric } from './kg/lyric.js';
import { getKgPic } from './kg/pic.js';
import { getTxLyric } from './tx/lyric.js';
import { getWyLyric } from './wy/lyric.js';
import { getMgLyric } from './mg/lyric.js';
import { logger } from '../logger.js';
/** 取歌词（best-effort，失败返回 null 不抛） */
export async function fetchLyric(platform, musicInfo) {
    try {
        switch (platform) {
            case 'kw':
                return await getKwLyric(musicInfo.songmid);
            case 'kg':
                return await getKgLyric(musicInfo);
            case 'tx':
                return await getTxLyric(musicInfo.songmid);
            case 'wy':
                return await getWyLyric(musicInfo.songmid);
            case 'mg':
                return await getMgLyric(musicInfo);
            default:
                return null;
        }
    }
    catch (err) {
        logger.warn({ platform, songmid: musicInfo.songmid, err: err.message }, '[metadata] lyric fetch failed');
        return null;
    }
}
/** 取封面 URL（best-effort，失败返回 null 不抛） */
export async function fetchCoverUrl(platform, musicInfo) {
    // 搜索结果自带封面直链就优先用（tx/wy/mg 都带）
    if (musicInfo.img && /^https?:/.test(musicInfo.img))
        return musicInfo.img;
    try {
        switch (platform) {
            case 'kw':
                return await getKwPic(musicInfo.songmid);
            case 'kg':
                return await getKgPic(musicInfo);
            default:
                return null;
        }
    }
    catch (err) {
        logger.warn({ platform, songmid: musicInfo.songmid, err: err.message }, '[metadata] cover fetch failed');
        return null;
    }
}
//# sourceMappingURL=metadata.js.map