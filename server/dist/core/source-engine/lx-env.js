/**
 * lx 环境模拟 — 依据 lx-music-desktop@9c364b4
 * src/main/modules/userApi/renderer/preload.js 逐项复刻
 *
 * 音源脚本视角的 globalThis.lx：
 *   - EVENT_NAMES { request, inited, updateAlert }
 *   - send(eventName, data) → Promise
 *   - on(eventName, handler)
 *   - request(url, options, callback) → abort()
 *   - utils.crypto { aesEncrypt, rsaEncrypt, randomBytes, md5 }
 *   - utils.buffer { from, bufToString }
 *   - utils.zlib { inflate, deflate }
 *   - currentScriptInfo / version '2.0.0' / env 'desktop'
 */
import { createCipheriv, publicEncrypt, constants, randomBytes, createHash } from 'node:crypto';
import zlib from 'node:zlib';
import needle from 'needle';
export const EVENT_NAMES = {
    request: 'request',
    inited: 'inited',
    updateAlert: 'updateAlert',
};
export const ALL_SOURCES = ['kw', 'kg', 'tx', 'wy', 'mg', 'local'];
const SUPPORT_QUALITYS = {
    kw: ['128k', '320k', 'flac', 'flac24bit'],
    kg: ['128k', '320k', 'flac', 'flac24bit'],
    tx: ['128k', '320k', 'flac', 'flac24bit'],
    wy: ['128k', '320k', 'flac', 'flac24bit'],
    mg: ['128k', '320k', 'flac', 'flac24bit'],
    local: [],
};
const SUPPORT_ACTIONS = {
    kw: ['musicUrl'],
    kg: ['musicUrl'],
    tx: ['musicUrl'],
    wy: ['musicUrl'],
    mg: ['musicUrl'],
    local: ['musicUrl', 'lyric', 'pic'],
};
/** preload.js 同款歌词校验 */
export function verifyLyricInfo(info) {
    const i = info;
    if (typeof info !== 'object' || info === null || typeof i.lyric !== 'string')
        throw new Error('failed');
    if (i.lyric.length > 51200)
        throw new Error('failed');
    return {
        lyric: i.lyric,
        tlyric: typeof i.tlyric === 'string' && i.tlyric.length < 5120 ? i.tlyric : null,
        rlyric: typeof i.rlyric === 'string' && i.rlyric.length < 5120 ? i.rlyric : null,
        lxlyric: typeof i.lxlyric === 'string' && i.lxlyric.length < 8192 ? i.lxlyric : null,
    };
}
/** preload.js 同款 URL 校验 */
export function verifyUrl(response) {
    if (typeof response !== 'string' || response.length > 2048 || !/^https?:/.test(response))
        throw new Error('failed');
    return response;
}
export class LxEnv {
    scriptInfo;
    hooks;
    isInited = false;
    isShowedUpdateAlert = false;
    requestHandler = null;
    constructor(scriptInfo, hooks) {
        this.scriptInfo = scriptInfo;
        this.hooks = hooks;
    }
    /** 构造暴露给音源脚本的 globalThis.lx 对象 */
    buildGlobal() {
        return {
            EVENT_NAMES,
            request: this.lxRequest,
            send: this.send,
            on: this.on,
            utils: {
                crypto: {
                    aesEncrypt(buffer, mode, key, iv) {
                        const cipher = createCipheriv(mode, key, iv);
                        return Buffer.concat([cipher.update(buffer), cipher.final()]);
                    },
                    rsaEncrypt(buffer, key) {
                        buffer = Buffer.concat([Buffer.alloc(128 - buffer.length), buffer]);
                        return publicEncrypt({ key, padding: constants.RSA_NO_PADDING }, buffer);
                    },
                    randomBytes(size) {
                        return randomBytes(size);
                    },
                    md5(str) {
                        return createHash('md5').update(str).digest('hex');
                    },
                },
                buffer: {
                    from(...args) {
                        return Buffer.from(...args);
                    },
                    bufToString(buf, format) {
                        return Buffer.from(buf, 'binary').toString(format);
                    },
                },
                zlib: {
                    inflate(buf) {
                        return new Promise((resolve, reject) => {
                            zlib.inflate(buf, (err, data) => (err ? reject(new Error(err.message)) : resolve(data)));
                        });
                    },
                    deflate(data) {
                        return new Promise((resolve, reject) => {
                            zlib.deflate(data, (err, buf) => (err ? reject(new Error(err.message)) : resolve(buf)));
                        });
                    },
                },
            },
            currentScriptInfo: { ...this.scriptInfo },
            version: '2.0.0',
            env: 'desktop',
        };
    }
    /** lx.request — needle 封装，与 preload.js 行为一致 */
    lxRequest = (url, options, callback) => {
        const { method = 'get', timeout, headers, body, form, formData } = options ?? {};
        const needleOptions = { headers };
        let data = null;
        if (body) {
            data = body;
        }
        else if (form) {
            data = form;
            needleOptions.json = false;
        }
        else if (formData) {
            data = formData;
            needleOptions.json = false;
        }
        needleOptions.response_timeout = typeof timeout === 'number' && timeout > 0 ? Math.min(timeout, 60_000) : 60_000;
        if (process.env.RO_PROBE_HTTP)
            console.log(`[lxRequest] ${method.toUpperCase()} ${url}`);
        let request = needle.request(method, url, data, needleOptions, (err, resp) => {
            try {
                if (err) {
                    callback(err, null, null);
                }
                else {
                    let respBody = resp.raw.toString();
                    try {
                        respBody = JSON.parse(respBody);
                    }
                    catch {
                        /* keep string */
                    }
                    callback(err, {
                        statusCode: resp.statusCode,
                        statusMessage: resp.statusMessage,
                        headers: resp.headers,
                        bytes: resp.bytes,
                        raw: resp.raw,
                        body: respBody,
                    }, respBody);
                }
            }
            catch (e) {
                this.hooks.onError(e.message);
            }
        }).request;
        return () => {
            if (request && !request.aborted)
                request.abort();
            request = null;
        };
    };
    send = (eventName, data) => {
        return new Promise((resolve, reject) => {
            switch (eventName) {
                case EVENT_NAMES.inited: {
                    if (this.isInited)
                        return reject(new Error('Script is inited'));
                    this.isInited = true;
                    this.handleInit(data);
                    resolve();
                    break;
                }
                case EVENT_NAMES.updateAlert: {
                    if (this.isShowedUpdateAlert)
                        return reject(new Error('The update alert can only be called once.'));
                    this.isShowedUpdateAlert = true;
                    this.handleUpdateAlert(data, resolve, reject);
                    break;
                }
                default:
                    reject(new Error('The event is not supported: ' + eventName));
            }
        });
    };
    on = (eventName, handler) => {
        if (eventName !== EVENT_NAMES.request)
            return Promise.reject(new Error('The event is not supported: ' + eventName));
        this.requestHandler = handler;
        return Promise.resolve();
    };
    handleInit(info) {
        if (!info) {
            this.hooks.onError('Missing required parameter init info');
            return;
        }
        const sources = {};
        try {
            for (const source of ALL_SOURCES) {
                const userSource = info.sources?.[source];
                if (!userSource || userSource.type !== 'music')
                    continue;
                const qualitys = SUPPORT_QUALITYS[source] ?? [];
                const actions = SUPPORT_ACTIONS[source] ?? [];
                sources[source] = {
                    type: 'music',
                    actions: actions.filter((a) => userSource.actions?.includes(a)),
                    qualitys: qualitys.filter((q) => userSource.qualitys?.includes(q)),
                };
            }
        }
        catch (error) {
            this.hooks.onError(error.message);
            return;
        }
        this.hooks.onInited(sources);
    }
    handleUpdateAlert(data, resolve, reject) {
        if (!data || typeof data !== 'object')
            return reject(new Error('parameter format error.'));
        if (!data.log || typeof data.log !== 'string')
            return reject(new Error('log is required.'));
        let log = data.log;
        let updateUrl = data.updateUrl;
        if (updateUrl && !/^https?:\/\/[^\s$.?#].[^\s]*$/.test(updateUrl) && updateUrl.length > 1024)
            updateUrl = undefined;
        if (log.length > 1024)
            log = log.substring(0, 1024) + '...';
        this.hooks.onUpdateAlert({ log, updateUrl });
        resolve();
    }
    /** 调用音源脚本注册的 request handler（musicUrl / lyric / pic） */
    async callAction(source, action, info) {
        if (!this.requestHandler)
            throw new Error('Request event is not defined');
        const response = await this.requestHandler({ source, action, info });
        switch (action) {
            case 'musicUrl':
                return verifyUrl(response);
            case 'lyric':
                return verifyLyricInfo(response);
            case 'pic':
                return verifyUrl(response);
            default:
                throw new Error('Unknown action: ' + String(action));
        }
    }
}
//# sourceMappingURL=lx-env.js.map