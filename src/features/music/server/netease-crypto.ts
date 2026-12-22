/**
 * 网易云音乐请求参数加密（对齐 MFC-Creations/NeteaseCloudMusicApi util/crypto.js，仅用 node:crypto）。
 *
 * 两套协议：
 *  - eapi：md5 校验串 + AES-128-ECB（PKCS/7），输出大写 hex 作为表单 params（其余接口用）；
 *  - weapi：明文 JSON 两次 AES-128-CBC（先 presetKey，再随机 secretKey）+ 无填充 RSA，
 *    输出表单 params / encSecKey（手机号登录接口用）。
 */
import { constants, createCipheriv, createHash, publicEncrypt } from 'node:crypto';

const EAPI_KEY = Buffer.from('e82ckenh8dichen8', 'utf8');
const EAPI_SEPARATOR = '-36cd479b6b5-';

/** weapi 固定 IV 与预置 AES 密钥 */
const WEAPI_IV = Buffer.from('0102030405060708', 'utf8');
const WEAPI_PRESET_KEY = Buffer.from('0CoJUm6Qyw8W8jud', 'utf8');
const WEAPI_BASE62 = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
/** 网易 1024 位 RSA 公钥（weapi encSecKey 用，无填充加密） */
const WEAPI_PUBLIC_KEY = `-----BEGIN PUBLIC KEY-----
MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQDgtQn2JZ34ZC28NWYpAUd98iZ37BUrX/aKzmFbt7clFSs6sXqHauqKWqdtLkF2KexO40H1YTX8z2lSgBBOAxLsvaklV8k4cBFK9snQXE9/DDaFt6Rr7iVZMldczhC0JNgTz+SHXT6CBHuX3e9SdB1Ua44oncaTWz7OBGLbCiK45wIDAQAB
-----END PUBLIC KEY-----`;
/** 1024 位 RSA 模长（字节） */
const RSA_BLOCK_SIZE = 128;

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

function aesCbcBase64(text: string, key: Buffer): string {
  const cipher = createCipheriv('aes-128-cbc', key, WEAPI_IV);
  return Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]).toString('base64');
}

function randomSecretKey(): string {
  let key = '';
  for (let i = 0; i < 16; i += 1) {
    key += WEAPI_BASE62.charAt(Math.round(Math.random() * 61));
  }
  return key;
}

/** weapi 加密：返回 POST 表单所需的 params 与 encSecKey */
export function weapiEncrypt(payload: Record<string, unknown>): {
  params: string;
  encSecKey: string;
} {
  const text = JSON.stringify(payload);
  const secretKey = randomSecretKey();
  const params = aesCbcBase64(
    aesCbcBase64(text, WEAPI_PRESET_KEY),
    Buffer.from(secretKey, 'utf8'),
  );

  // 无填充 RSA：随机密钥反转后左补零到 128 字节，做原始模幂运算
  const raw = Buffer.from(secretKey.split('').reverse().join(''), 'utf8');
  const padded = Buffer.concat([Buffer.alloc(RSA_BLOCK_SIZE - raw.length), raw]);
  const encSecKey = publicEncrypt(
    { key: WEAPI_PUBLIC_KEY, padding: constants.RSA_NO_PADDING },
    padded,
  ).toString('hex');
  return { params, encSecKey };
}
