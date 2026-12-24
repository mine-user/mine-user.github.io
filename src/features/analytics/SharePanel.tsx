'use client';

import { useState } from 'react';
import { createShare, deleteShare, type ShareLink } from './lib/analyticsApi';
import { Panel } from './ui';

const INPUT =
  'rounded-md border border-white/10 bg-black/30 px-2 py-1 text-xs text-gray-100 placeholder:text-gray-600 focus:border-blue-500/60 focus:outline-none';
const BUTTON =
  'rounded-md border border-white/10 px-2 py-1 text-xs text-gray-300 transition-colors hover:bg-white/5 hover:text-gray-100 disabled:opacity-50';

const sharePath = (token: string) => `/analytics/share?token=${token}`;

function describeShareError(cause: unknown): string {
  const message = cause instanceof Error ? cause.message : String(cause);
  if (message === 'unauthorized') return '登录状态失效，请重新登录';
  return `操作失败：${message}`;
}

/**
 * 公共分享链接：给「不想给账号、但想看数」的场景。
 *
 * token 就是凭据，链接谁拿到谁能看（只读、只有 5 张维度表），
 * 所以这里同时给了过期天数与删除，出问题能立刻收回。
 */
export function SharePanel({ shares, onChanged }: { shares: ShareLink[]; onChanged: () => void }) {
  const [note, setNote] = useState('');
  const [days, setDays] = useState('30');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const submit = () => {
    if (busy) return;
    const parsed = Number(days);
    setBusy(true);
    setError(null);
    void (async () => {
      try {
        await createShare({
          note: note.trim() || undefined,
          days: Number.isFinite(parsed) && parsed > 0 ? parsed : undefined,
        });
        setNote('');
        onChanged();
      } catch (cause) {
        setError(describeShareError(cause));
      } finally {
        setBusy(false);
      }
    })();
  };

  const remove = (id: string) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    void (async () => {
      try {
        await deleteShare(id);
        onChanged();
      } catch (cause) {
        setError(describeShareError(cause));
      } finally {
        setBusy(false);
      }
    })();
  };

  const copy = (token: string) => {
    const url = `${window.location.origin}${sharePath(token)}`;
    void (async () => {
      try {
        await navigator.clipboard.writeText(url);
        setCopied(token);
        // 2 秒后恢复，避免按钮一直停在「已复制」
        setTimeout(() => setCopied((current) => (current === token ? null : current)), 2000);
      } catch {
        setError('复制失败：浏览器拒绝访问剪贴板，请手动复制链接');
      }
    })();
  };

  return (
    <Panel title="公共分享链接" hint="只读 · 不含原始事件与会话明细">
      {shares.length === 0 ? (
        <p className="mb-3 text-xs text-gray-500">还没有分享链接。生成一条，把网址发给对方即可。</p>
      ) : (
        <ul className="mb-3 space-y-2">
          {shares.map((share) => (
            <li
              key={share.id}
              className="flex flex-wrap items-center gap-2 rounded-lg border border-white/5 bg-black/20 px-2 py-1.5 text-xs"
            >
              <span className="truncate text-gray-300" title={share.note ?? ''}>
                {share.note || '未命名链接'}
              </span>
              <span className="text-[11px] text-gray-600">
                {share.expires_at
                  ? `${new Date(share.expires_at).toLocaleDateString('zh-CN')} 过期`
                  : '永不过期'}
              </span>
              <span className="ml-auto flex items-center gap-2">
                <a href={sharePath(share.token)} target="_blank" rel="noreferrer" className={BUTTON}>
                  打开
                </a>
                <button type="button" onClick={() => copy(share.token)} className={BUTTON}>
                  {copied === share.token ? '已复制' : '复制链接'}
                </button>
                <button
                  type="button"
                  onClick={() => remove(share.id)}
                  disabled={busy}
                  className="text-[11px] text-gray-500 transition-colors hover:text-red-300"
                >
                  删除
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="备注（给谁看）"
          className={`${INPUT} w-40`}
        />
        <label className="flex items-center gap-1 text-[11px] text-gray-500">
          有效期
          <input
            value={days}
            onChange={(e) => setDays(e.target.value)}
            inputMode="numeric"
            className={`${INPUT} w-14 text-center`}
          />
          天
        </label>
        <button type="button" onClick={submit} disabled={busy} className={BUTTON}>
          生成链接
        </button>
      </div>
      {error ? <p className="mt-2 text-[11px] text-red-300">{error}</p> : null}
    </Panel>
  );
}
