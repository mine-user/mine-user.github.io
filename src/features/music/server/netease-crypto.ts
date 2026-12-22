/**
 * 网易云音乐 weapi 参数加密（移植自 NeteaseCloudMusicApi util/crypto.js，仅用 node:crypto）。
 *
 * 加密流程：
 *  1. 明文 JSON 先用固定 presetKey 做 AES-128-CBC（PKCS#7）加密并 base64；
 *  2. 再用随机 16 位 base62 secretKey 做一次 AES-128-CBC 加密，得到 params；
 *  3. secretKey 反转后用网易公钥做无填充 RSA 加密（左补零到 128 字节），转 hex 得到 encSecKey。
 */
import { constants, createCipheriv, createHash, publicEncrypt } from 'node:crypto';

const IV = Buffer.from('0102030405060708', 'utf8');
const PRESET_KEY = Buffer.from('0CoJUm6Qyw8W8jud', 'utf8');
const BASE62 = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const PUBLIC_KEY = `-----BEGIN PUBLIC KEY-----
MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQDgtQn2JZ34ZC28NWYpAUd98iZ37BUrX/aKzmFbt7clFSs6sXqHauqKWqdtLkF2KexO40H1YTX8z2lSgBBOAxLsvaklV8k4cBFK9snQXE9/DDaFt6Rr7iVZMldczhC0JNgTz+SHXT6CBHuX3e9SdB1Ua44oncaTWz7OBGLbCiK45wIDAQAB
-----END PUBLIC KEY-----`;
/** 1024 位 RSA 模长（字节） */
const RSA_BLOCK_SIZE = 128;

function aesEncryptBase64(text: string, key: Buffer): string {
  const cipher = createCipheriv('aes-128-cbc', key, IV);
  return Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]).toString('base64');
}

/** 无填充 RSA：明文左补零到 128 字节后做原始模幂运算 */
function rsaEncryptNoPadding(text: string): string {
  const raw = Buffer.from(text, 'utf8');
  if (raw.length > RSA_BLOCK_SIZE) {
    throw new Error('RSA 明文超过 128 字节');
  }
  const padded = Buffer.concat([Buffer.alloc(RSA_BLOCK_SIZE - raw.length), raw]);
  return publicEncrypt(
    { key: PUBLIC_KEY, padding: constants.RSA_NO_PADDING },
    padded,
  ).toString('hex');
}

export function md5Hex(text: string): string {
  return createHash('md5').update(text, 'utf8').digest('hex');
}

function randomSecretKey(): string {
  let key = '';
  for (let i = 0; i < 16; i += 1) {
    key += BASE62.charAt(Math.round(Math.random() * 61));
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
  const params = aesEncryptBase64(
    aesEncryptBase64(text, PRESET_KEY),
    Buffer.from(secretKey, 'utf8'),
  );
  const encSecKey = rsaEncryptNoPadding(secretKey.split('').reverse().join(''));
  return { params, encSecKey };
}
