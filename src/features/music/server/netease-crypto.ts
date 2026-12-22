/**
 * 网易云音乐 eapi 参数加密（移植自 NeteaseCloudMusicApi util/crypto.js，仅用 node:crypto）。
 *
 * 加密流程：
 *  1. 拼接待签名串 `nobody${url}use${JSON.stringify(data)}md5forencrypt` 并取 md5 摘要；
 *  2. 拼接 `${url}-36cd479b6b5-${data}-36cd479b6b5-${digest}`；
 *  3. 用固定 eapiKey 做 AES-128-ECB（PKCS/7）加密，输出大写 hex 作为表单 params 提交。
 */
import { createCipheriv, createHash } from 'node:crypto';

const EAPI_KEY = Buffer.from('e82ckenh8dichen8', 'utf8');
const EAPI_SEPARATOR = '-36cd479b6b5-';

export function md5Hex(text: string): string {
  return createHash('md5').update(text, 'utf8').digest('hex');
}

/** eapi 加密：返回 POST 表单所需的 params（大写 hex） */
export function eapiEncrypt(
  url: string,
  payload: Record<string, unknown>,
): { params: string } {
  const text = JSON.stringify(payload);
  const digest = md5Hex(`nobody${url}use${text}md5forencrypt`);
  const data = `${url}${EAPI_SEPARATOR}${text}${EAPI_SEPARATOR}${digest}`;
  const cipher = createCipheriv('aes-128-ecb', EAPI_KEY, null);
  const params = Buffer.concat([cipher.update(data, 'utf8'), cipher.final()])
    .toString('hex')
    .toUpperCase();
  return { params };
}
