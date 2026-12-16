/**
 * 适配器请求层 — 替代上游 src/renderer/utils/request.js 的 httpFetch
 * 返回 { promise, abort }，与上游调用习惯保持一致，便于逐文件移植
 */
import needle from 'needle';
const DEFAULT_TIMEOUT = 15_000;
export function httpFetch(url, options = {}) {
    const { method = 'get', headers, body, form, timeout = DEFAULT_TIMEOUT } = options;
    const needleOpts = {
        headers,
        response_timeout: timeout,
        open_timeout: timeout,
        follow_max: 5,
        compressed: true,
    };
    let data = null;
    if (body)
        data = body;
    else if (form) {
        data = form;
        needleOpts.json = false;
    }
    if (method === 'post' && body && typeof body === 'object')
        needleOpts.json = true;
    let aborted = false;
    let reqRef = null;
    const promise = new Promise((resolve, reject) => {
        const stream = needle.request(method, url, data, needleOpts, (err, resp) => {
            if (aborted)
                return reject(new Error('aborted'));
            if (err)
                return reject(err);
            // needle 已按 content-encoding 解压；body 可能是对象(JSON)/字符串/Buffer
            let respBody = resp.body;
            if (Buffer.isBuffer(respBody))
                respBody = respBody.toString();
            if (typeof respBody === 'string') {
                try {
                    respBody = JSON.parse(respBody);
                }
                catch {
                    /* keep as string */
                }
            }
            resolve({ statusCode: resp.statusCode, headers: resp.headers, body: respBody });
        });
        reqRef = stream.request ?? null;
    });
    return {
        promise,
        abort: () => {
            aborted = true;
            reqRef?.abort?.();
        },
    };
}
//# sourceMappingURL=http.js.map