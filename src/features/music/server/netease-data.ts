/**
 * 网易云音乐辅助数据（对齐 MFC-Creations/NeteaseCloudMusicApi 的 data 目录）：
 *  - 国内 IP 段（china_ip_ranges.txt 转换的 JSON）：按权重生成随机国内 IP；
 *  - deviceId 候选列表（deviceid.txt 转换的 JSON）：随机选取设备标识。
 * 以 JSON 模块随代码打包，避免服务端运行期读文件（兼容 Vercel Serverless）。
 */
import { randomBytes } from 'node:crypto';

import cidrList from './data/china-ip-ranges.json';
import deviceIds from './data/deviceids.json';

interface IpRange {
  start: number;
  end: number;
  count: number;
}

function ipToInt(ip: string): number {
  const [a = 0, b = 0, c = 0, d = 0] = ip.split('.').map(Number);
  return ((a << 24) >>> 0) + (b << 16) + (c << 8) + d;
}

function intToIp(value: number): string {
  return [
    (value >>> 24) & 0xff,
    (value >>> 16) & 0xff,
    (value >>> 8) & 0xff,
    value & 0xff,
  ].join('.');
}

function parseCidr(cidr: string): IpRange | null {
  const [ipStr, prefixStr] = cidr.split('/');
  if (!ipStr || prefixStr === undefined) return null;
  const prefix = Number(prefixStr);
  if (!Number.isInteger(prefix) || prefix < 0 || prefix > 32) return null;
  const ipInt = ipToInt(ipStr);
  const mask = (0xffffffff << (32 - prefix)) >>> 0;
  const start = (ipInt & mask) >>> 0;
  const end = (start | (~mask >>> 0)) >>> 0;
  return { start, end, count: end - start + 1 };
}

const CHINA_IP_RANGES: { ranges: IpRange[]; total: number } = (() => {
  const ranges: IpRange[] = [];
  let total = 0;
  for (const cidr of cidrList as string[]) {
    const range = parseCidr(cidr);
    if (!range) continue;
    ranges.push(range);
    total += range.count;
  }
  return { ranges, total };
})();

/** 按权重随机生成国内 IP：先按 IP 总数随机偏移选中 CIDR 段，再在段内随机取 IP */
export function generateRandomChineseIp(): string {
  const { ranges, total } = CHINA_IP_RANGES;
  if (total <= 0 || ranges.length === 0) {
    // 数据加载失败时的兜底
    return `116.${Math.floor(Math.random() * 70) + 25}.${Math.floor(Math.random() * 254) + 1}.${Math.floor(Math.random() * 254) + 1}`;
  }
  let offset = Math.floor(Math.random() * total);
  let chosen = ranges[ranges.length - 1];
  for (const range of ranges) {
    if (offset < range.count) {
      chosen = range;
      break;
    }
    offset -= range.count;
  }
  if (!chosen) return '116.25.146.177';
  return intToIp(chosen.start + Math.floor(Math.random() * chosen.count));
}

/** 从 deviceid.txt 转换的列表中随机取一个设备 ID（52 位十六进制）；异常时回退生成 */
export function pickDeviceId(): string {
  const list = deviceIds as string[];
  if (list.length > 0) {
    const value = list[Math.floor(Math.random() * list.length)];
    if (value && /^[0-9A-Fa-f]{32,}$/.test(value)) return value.toUpperCase();
  }
  return randomBytes(26).toString('hex').toUpperCase();
}
