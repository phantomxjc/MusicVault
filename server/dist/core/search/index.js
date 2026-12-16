/**
 * SearchService — 统一 5 平台搜索适配器
 * - searchPlatform: 单平台搜索
 * - searchAggregate: 并发查所有(或指定)平台，合并结果（不跨平台去重，保留各平台来源）
 */
import kw from '../adapters/kw/musicSearch.js';
import kg from '../adapters/kg/musicSearch.js';
import tx from '../adapters/tx/musicSearch.js';
import wy from '../adapters/wy/musicSearch.js';
import mg from '../adapters/mg/musicSearch.js';
import kwSongList from '../adapters/kw/songList.js';
import kgSongList from '../adapters/kg/songList.js';
import txSongList from '../adapters/tx/songList.js';
import wySongList from '../adapters/wy/songList.js';
import mgSongList from '../adapters/mg/songList.js';
import { logger } from '../logger.js';
const ADAPTERS = { kw, kg, tx, wy, mg };
const SONGLIST_ADAPTERS = {
    kw: kwSongList, kg: kgSongList, tx: txSongList, wy: wySongList, mg: mgSongList,
};
export const ALL_PLATFORMS = ['kw', 'kg', 'tx', 'wy', 'mg'];
export function isPlatform(p) {
    return ALL_PLATFORMS.includes(p);
}
export const searchService = {
    async searchPlatform(platform, keyword, page = 1, limit) {
        const adapter = ADAPTERS[platform];
        return adapter.search(keyword, page, limit);
    },
    /** 并发查询多个平台；单平台失败不影响其它平台（容错聚合） */
    async searchAggregate(keyword, page = 1, platforms = ALL_PLATFORMS, limit) {
        const settled = await Promise.allSettled(platforms.map((p) => ADAPTERS[p].search(keyword, page, limit)));
        const results = settled.map((s, i) => {
            const platform = platforms[i];
            if (s.status === 'fulfilled') {
                return { platform, ok: true, total: s.value.total, list: s.value.list };
            }
            const error = s.reason instanceof Error ? s.reason.message : String(s.reason);
            logger.warn(`[search] ${platform} failed: ${error}`);
            return { platform, ok: false, total: 0, list: [], error };
        });
        return { keyword, page, results };
    },
    async searchSongList(platform, keyword, page = 1, limit) {
        return SONGLIST_ADAPTERS[platform].search(keyword, page, limit);
    },
    async searchSongListAggregate(keyword, page = 1, platforms = ALL_PLATFORMS, limit) {
        const settled = await Promise.allSettled(platforms.map((p) => SONGLIST_ADAPTERS[p].search(keyword, page, limit)));
        const results = settled.map((s, i) => {
            const platform = platforms[i];
            if (s.status === 'fulfilled') {
                return { platform, ok: true, total: s.value.total, list: s.value.list };
            }
            const error = s.reason instanceof Error ? s.reason.message : String(s.reason);
            logger.warn(`[songlist] ${platform} failed: ${error}`);
            return { platform, ok: false, total: 0, list: [], error };
        });
        return { keyword, page, results };
    },
    async getSongListDetail(platform, id, page = 1) {
        return SONGLIST_ADAPTERS[platform].getListDetail(id, page);
    },
};
//# sourceMappingURL=index.js.map