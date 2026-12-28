/**
 * IndexNow URL 推送脚本。
 *
 * 只提交公开页面 URL；密钥文件是站点根路径下的所有权证明，不属于需要隐藏的凭据。
 * 默认从 https://api.indexnow.org 提交，Bing、Yandex 等参与方会共享索引通知。
 * Google 不参与 IndexNow；Google 收录仍需 Search Console / Sitemap 提交。
 */
import { readFile } from 'node:fs/promises';

const DEFAULT_SITE_URL = 'https://www.zhang-wentao.tech';
const DEFAULT_KEY_LOCATION = `${DEFAULT_SITE_URL}/indexnow-key.txt`;
const INDEXNOW_ENDPOINT = 'https://api.indexnow.org/indexnow';
const MAX_URLS = 10_000;

const siteUrl = (process.env.SITE_URL || DEFAULT_SITE_URL).replace(/\/+$/, '');
const siteOrigin = new URL(siteUrl).origin;
const keyLocation = (process.env.INDEXNOW_KEY_LOCATION || DEFAULT_KEY_LOCATION).trim();

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const readKey = async (): Promise<string> => {
  const envKey = process.env.INDEXNOW_KEY?.trim();
  if (envKey) return envKey;
  return (await readFile('public/indexnow-key.txt', 'utf8')).trim();
};

const normalizeUrls = (values: readonly string[]): string[] => {
  const urls = values
    .flatMap((value) => value.split(/[\s,]+/))
    .map((value) => value.trim())
    .filter(Boolean)
    .map((value) => new URL(value, siteUrl).href)
    .filter((url) => new URL(url).origin === siteOrigin);

  return [...new Set(urls)].slice(0, MAX_URLS);
};

const fetchSitemapUrls = async (): Promise<string[]> => {
  const response = await fetch(`${siteUrl}/sitemap.xml`, { cache: 'no-store' });
  if (!response.ok) {
    throw new Error(`读取 sitemap 失败：HTTP ${response.status}`);
  }

  const xml = await response.text();
  const matches = xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g);
  return normalizeUrls([...matches].map((match) => match[1]!));
};

const waitForKeyFile = async (key: string): Promise<void> => {
  const attempts = 12;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const response = await fetch(keyLocation, { cache: 'no-store' });
      if (response.ok && (await response.text()).trim() === key) {
        console.log(`IndexNow 密钥文件已可访问：${keyLocation}`);
        return;
      }
    } catch (error) {
      console.warn(`等待 IndexNow 密钥文件（${attempt}/${attempts}）：${(error as Error).message}`);
    }

    if (attempt < attempts) await sleep(5_000);
  }

  throw new Error(`IndexNow 密钥文件尚未就绪或内容不一致：${keyLocation}`);
};

const main = async (): Promise<void> => {
  const key = await readKey();
  if (!/^[A-Za-z0-9-]{8,128}$/.test(key)) {
    throw new Error('IndexNow key 必须是 8-128 位字母、数字或连字符。');
  }

  const cliUrls = process.argv.slice(2);
  const envUrls = process.env.INDEXNOW_URLS?.split(/[\n,]+/) ?? [];
  let urls = normalizeUrls([...cliUrls, ...envUrls]);

  if (urls.length === 0) {
    try {
      urls = await fetchSitemapUrls();
    } catch (error) {
      console.warn(`读取 sitemap 失败，回退提交首页：${(error as Error).message}`);
      urls = normalizeUrls([siteUrl]);
    }
  }

  if (urls.length === 0) {
    throw new Error('没有可提交的同域 URL。');
  }

  if (process.env.INDEXNOW_SKIP_KEY_WAIT !== 'true') {
    await waitForKeyFile(key);
  }

  const payload = {
    host: new URL(siteUrl).host,
    key,
    keyLocation,
    urlList: urls,
  };

  const response = await fetch(
    process.env.INDEXNOW_ENDPOINT?.trim() || INDEXNOW_ENDPOINT,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify(payload),
    },
  );

  if (![200, 202].includes(response.status)) {
    const detail = (await response.text().catch(() => '')).slice(0, 500);
    throw new Error(`IndexNow 提交失败：HTTP ${response.status}${detail ? ` ${detail}` : ''}`);
  }

  console.log(`IndexNow 已接收 ${urls.length} 个 URL（HTTP ${response.status}）。`);
  for (const url of urls) console.log(`- ${url}`);
};

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
