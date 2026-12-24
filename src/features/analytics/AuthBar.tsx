'use client';

import { useState, useSyncExternalStore } from 'react';
import { getAuthSessionSnapshot, signInWithPassword, signOut, subscribeAuth } from './lib/auth';

/** GoTrue 的报错是英文短句，翻译成用户能自己处理的提示 */
function describeLoginError(cause: unknown): string {
  const message = cause instanceof Error ? cause.message : String(cause);
  if (/invalid/i.test(message)) return '邮箱或密码不正确';
  if (/confirm|not confirmed/i.test(message)) return '该账号邮箱尚未确认';
  if (/rate|too many/i.test(message)) return '尝试过于频繁，稍后再试';
  return `登录失败：${message}`;
}

const INPUT =
  'w-28 rounded-md border border-white/10 bg-black/30 px-2 py-1 text-xs text-gray-100 placeholder:text-gray-600 focus:border-blue-500/60 focus:outline-none sm:w-36';
const BUTTON =
  'rounded-md border border-white/10 px-2 py-1 text-xs text-gray-300 transition-colors hover:bg-white/5 hover:text-gray-100 disabled:opacity-50';

/**
 * 看板的登录态入口：未登录给邮箱密码表单，已登录给「邮箱 + 退出登录」。
 *
 * 为什么把退出登录放在这里：查询接口读的是 service_role，token 就是这个看板的全权凭据。
 * 共用电脑上必须能一键吊销本地 token，而不是等它自然过期。
 */
export function AuthBar() {
  const session = useSyncExternalStore(subscribeAuth, getAuthSessionSnapshot, () => null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    void (async () => {
      try {
        await signInWithPassword(email.trim(), password);
        setPassword('');
      } catch (cause) {
        setError(describeLoginError(cause));
      } finally {
        setBusy(false);
      }
    })();
  };

  const logout = () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    // signOut 内部已经把本地 token 清掉，网络失败也不影响「已退出」的结果
    void (async () => {
      try {
        await signOut();
      } finally {
        setBusy(false);
      }
    })();
  };

  if (session) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <span className="max-w-[10rem] truncate text-xs text-gray-400" title={session.email}>
          {session.email || 'admin'}
        </span>
        <button type="button" onClick={logout} disabled={busy} className={BUTTON}>
          退出登录
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex flex-wrap items-center justify-end gap-2">
        <input
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="邮箱"
          autoComplete="username"
          className={INPUT}
        />
        <input
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') submit();
          }}
          placeholder="密码"
          autoComplete="current-password"
          className={INPUT}
        />
        <button type="button" onClick={submit} disabled={busy} className={BUTTON}>
          {busy ? '登录中…' : '登录'}
        </button>
      </div>
      {error ? <p className="text-[11px] text-red-300">{error}</p> : null}
    </div>
  );
}
