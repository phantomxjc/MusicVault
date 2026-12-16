import { sourceEngine } from '../core/source-engine/index.js';
import { taskStore } from '../core/db/index.js';
const startedAt = Date.now();
export async function statusRoutes(app) {
    app.get('/api/v1/status', async () => {
        const sources = sourceEngine.list();
        // 统计口径：从数据库全量拉取（不受 /tasks 的 LIMIT 200 截断），避免"已完成"卡在 200
        const tasks = taskStore.list({ limit: 1000000 });
        const count = (s) => tasks.filter((t) => t.status === s).length;
        return {
            app: 'ro',
            version: '0.1.0',
            uptimeSec: Math.floor((Date.now() - startedAt) / 1000),
            node: process.version,
            memoryMB: Math.round(process.memoryUsage().rss / 1024 / 1024),
            sources: {
                loaded: sources.length,
                ready: sources.filter((s) => s.status === 'ready' && s.enabled).length,
            },
            tasks: {
                total: tasks.length,
                pending: count('pending'),
                active: count('active'),
                completed: count('completed') + count('completed_with_warnings'),
                failed: count('failed') + count('cancelled'),
            },
        };
    });
}
//# sourceMappingURL=status.js.map