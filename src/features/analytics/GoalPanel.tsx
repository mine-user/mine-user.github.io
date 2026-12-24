'use client';

import { useState } from 'react';
import { createGoal, deleteGoal, type GoalRow } from './lib/analyticsApi';
import { Panel, formatNumber, formatPercent } from './ui';

const INPUT =
  'rounded-md border border-white/10 bg-black/30 px-2 py-1 text-xs text-gray-100 placeholder:text-gray-600 focus:border-blue-500/60 focus:outline-none';
const BUTTON =
  'rounded-md border border-white/10 px-2 py-1 text-xs text-gray-300 transition-colors hover:bg-white/5 hover:text-gray-100 disabled:opacity-50';

function describeGoalError(cause: unknown): string {
  const message = cause instanceof Error ? cause.message : String(cause);
  if (message.endsWith('-409')) return '同名目标已存在';
  if (message === 'unauthorized') return '登录状态失效，请重新登录';
  return `操作失败：${message}`;
}

/**
 * 目标转化（Goals）。
 *
 * 口径由服务端 analytics_goal_stats 定：conversions 是事件触发次数，
 * sessions/visitors 是按会话/访客去重，rate 的分母是同期全部会话——
 * 前端只负责展示，不再自己算，避免两个口径。
 */
export function GoalPanel({ goals, onChanged }: { goals: GoalRow[]; onChanged: () => void }) {
  const [name, setName] = useState('');
  const [event, setEvent] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    if (busy) return;
    const trimmedName = name.trim();
    const trimmedEvent = event.trim();
    if (!trimmedName || !trimmedEvent) {
      setError('目标名与事件名都要填');
      return;
    }

    setBusy(true);
    setError(null);
    void (async () => {
      try {
        await createGoal(trimmedName, trimmedEvent);
        setName('');
        setEvent('');
        onChanged();
      } catch (cause) {
        setError(describeGoalError(cause));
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
        await deleteGoal(id);
        onChanged();
      } catch (cause) {
        setError(describeGoalError(cause));
      } finally {
        setBusy(false);
      }
    })();
  };

  return (
    <Panel title="目标转化" hint="转化率 = 触发会话 / 同期全部会话">
      {goals.length === 0 ? (
        <p className="mb-3 text-xs text-gray-500">
          还没有目标。填一个自定义事件名（例如 <code className="text-gray-400">signup</code>
          ），就能看到它的转化量与会话转化率。
        </p>
      ) : (
        <div className="mb-3 overflow-x-auto">
          <table className="w-full min-w-[36rem] text-xs">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-wide text-gray-500">
                <th className="pb-2 font-normal">目标</th>
                <th className="pb-2 font-normal">事件</th>
                <th className="pb-2 text-right font-normal">转化</th>
                <th className="pb-2 text-right font-normal">会话</th>
                <th className="pb-2 text-right font-normal">访客</th>
                <th className="pb-2 text-right font-normal">转化率</th>
                <th className="pb-2" />
              </tr>
            </thead>
            <tbody className="text-gray-300">
              {goals.map((goal) => (
                <tr key={goal.id} className="border-t border-white/5">
                  <td className="py-1.5 pr-2">{goal.name}</td>
                  <td className="py-1.5 pr-2 font-mono text-[11px] text-gray-400">{goal.event}</td>
                  <td className="py-1.5 text-right tabular-nums">{formatNumber(goal.conversions)}</td>
                  <td className="py-1.5 text-right tabular-nums">{formatNumber(goal.sessions)}</td>
                  <td className="py-1.5 text-right tabular-nums">{formatNumber(goal.visitors)}</td>
                  <td className="py-1.5 text-right tabular-nums text-gray-100">
                    {formatPercent(goal.rate)}
                  </td>
                  <td className="py-1.5 pl-2 text-right">
                    <button
                      type="button"
                      onClick={() => remove(goal.id)}
                      disabled={busy}
                      className="text-[11px] text-gray-500 transition-colors hover:text-red-300"
                    >
                      删除
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="目标名（如 注册）"
          className={`${INPUT} w-32`}
        />
        <input
          value={event}
          onChange={(e) => setEvent(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') submit();
          }}
          placeholder="事件名（如 signup）"
          className={`${INPUT} w-36 font-mono`}
        />
        <button type="button" onClick={submit} disabled={busy} className={BUTTON}>
          新建目标
        </button>
      </div>
      {error ? <p className="mt-2 text-[11px] text-red-300">{error}</p> : null}
    </Panel>
  );
}
