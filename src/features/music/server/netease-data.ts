/**
 * 网易云音乐辅助数据与随机标识生成：
 *  - 国内 IP 段（data/china-ip-ranges.json，由 china_ip_ranges.txt 转换）：按权重生成随机国内 IP，
 *    生成时避开每个 CIDR 段的网络地址与广播地址；
 *  - deviceId：按网易云客户端格式自动随机生成 52 位大写十六进制字符串（不再内置 deviceid.txt 列表）。
 * IP 段 JSON 随代码打包，避免服务端运行期读文件（兼容 Vercel Serverless）。
 */
import { randomBytes } from 'node:crypto';

import cidrList from './data/china-ip-ranges.json';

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
  // 可分配主机地址：避开网络地址（start）与广播地址（end）；/31、/32 无主机位则保留整段
  const hasHostBits = end - start >= 2;
  const hostStart = hasHostBits ? start + 1 : start;
  const hostEnd = hasHostBits ? end - 1 : end;
  return { start: hostStart, end: hostEnd, count: hostEnd - hostStart + 1 };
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

/** 按权重随机生成国内 IP：先按可分配 IP 总数随机偏移选中 CIDR 段，再在段内随机取 IP */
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

/** 自动随机生成 deviceId：52 位大写十六进制（与网易云客户端格式一致，不依赖内置列表） */
export function generateDeviceId(): string {
  return randomBytes(26).toString('hex').toUpperCase();
}
