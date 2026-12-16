import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
// server/src/core → 项目根目录 ro/
export const ROOT_DIR = path.resolve(__dirname, '../../..');
const CONFIG_PATH = process.env.RO_CONFIG ?? path.join(ROOT_DIR, 'config.yaml');
function applyEnvOverrides(cfg) {
    // RO_SERVER_PORT / RO_SERVER_HOST / RO_AUTH_APIKEY / RO_LOG_LEVEL 等简单覆盖
    if (process.env.RO_SERVER_PORT)
        cfg.server.port = Number(process.env.RO_SERVER_PORT);
    if (process.env.RO_SERVER_HOST)
        cfg.server.host = process.env.RO_SERVER_HOST;
    if (process.env.RO_AUTH_APIKEY)
        cfg.auth.apiKey = process.env.RO_AUTH_APIKEY;
    if (process.env.RO_LOG_LEVEL)
        cfg.log.level = process.env.RO_LOG_LEVEL;
}
export function loadConfig() {
    const raw = fs.readFileSync(CONFIG_PATH, 'utf8');
    const cfg = YAML.parse(raw);
    applyEnvOverrides(cfg);
    // 相对路径统一相对项目根目录解析
    cfg.download.dir = path.resolve(ROOT_DIR, cfg.download.dir);
    cfg.sources.dir = path.resolve(ROOT_DIR, cfg.sources.dir);
    return cfg;
}
export function saveConfig(cfg) {
    // 写回时把绝对路径还原为相对（避免把机器绝对路径固化进 yaml）
    const out = JSON.parse(JSON.stringify(cfg));
    out.download.dir = path.relative(ROOT_DIR, cfg.download.dir) || cfg.download.dir;
    out.sources.dir = path.relative(ROOT_DIR, cfg.sources.dir) || cfg.sources.dir;
    fs.writeFileSync(CONFIG_PATH, YAML.stringify(out), 'utf8');
}
export const config = loadConfig();
/**
 * 运行时局部更新配置（设置页用）。深合并 patch → 保存到 yaml → 原地更新 config 对象。
 * 注意：server/auth 等需重启才生效的字段，这里只落盘，运行态不强制刷新。
 */
export function patchConfig(patch) {
    deepMerge(config, patch);
    // 路径字段重新解析为绝对路径
    config.download.dir = path.resolve(ROOT_DIR, config.download.dir);
    config.sources.dir = path.resolve(ROOT_DIR, config.sources.dir);
    saveConfig(config);
    return config;
}
function deepMerge(target, patch) {
    for (const [k, v] of Object.entries(patch)) {
        if (v === undefined)
            continue;
        if (v !== null && typeof v === 'object' && !Array.isArray(v) && typeof target[k] === 'object' && target[k] !== null) {
            deepMerge(target[k], v);
        }
        else {
            target[k] = v;
        }
    }
}
//# sourceMappingURL=config.js.map