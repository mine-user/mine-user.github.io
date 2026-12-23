'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

import {
  IconCircleAlert,
  IconCircleCheck,
  IconLoader,
  IconQrCode,
  IconWallet,
} from '@/components/icons';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';

import { createDonationIntent, DonateError, queryDonation } from './client';
import type { DonationIntent } from './types';
import {
  DONATION_AGGREGATE_PAY_URL,
  DONATION_MAX_AMOUNT,
  DONATION_MIN_AMOUNT,
  IS_PAGES_DEPLOY,
} from '@/config/site';
import { captureException, trackEvent } from '@/lib/umami';

interface IDonateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/* ------------------------------- 官方收银台 ------------------------------- */

type Phase = 'idle' | 'creating' | 'waiting' | 'paid' | 'error';

const POLL_INTERVAL_MS = 3_000;

/**
 * 主站官方收银台：生成聚合下单意图，扫码后由 `/pay` 收银台识别渠道，
 * 支付结果经服务端轮询确认。需要 `/api/donate/*` 动态路由。
 */
const OfficialDonateDialog: React.FC<IDonateDialogProps> = ({ open, onOpenChange }) => {
  const router = useRouter();
  const [environment] = useState(() => ({
    isMobile: /Android|iPhone|iPad|iPod|Mobile|HarmonyOS/i.test(window.navigator.userAgent),
  }));
  const [customAmount, setCustomAmount] = useState('');
  const [phase, setPhase] = useState<Phase>('idle');
  const [intent, setIntent] = useState<DonationIntent | null>(null);
  const [message, setMessage] = useState('');
  const [qrState, setQrState] = useState<{
    url: string;
    dataUrl: string;
    failed: boolean;
  } | null>(null);
  /** 用于丢弃关闭弹窗后返回的旧下单结果 */
  const requestSeq = useRef(0);

  const amount = Number(customAmount);
  const amountValid =
    Number.isInteger(amount) && amount >= DONATION_MIN_AMOUNT && amount <= DONATION_MAX_AMOUNT;
  const submitting = phase === 'creating' || phase === 'waiting';
  const payUrl = intent
    ? `${typeof window === 'undefined' ? '' : window.location.origin}/pay?t=${encodeURIComponent(intent.token)}`
    : '';
  const qrDataUrl = qrState?.url === payUrl ? qrState.dataUrl : '';
  const qrFailed = qrState?.url === payUrl ? qrState.failed : false;

  // 聚合二维码：内容为站内收银台地址
  useEffect(() => {
    if (!payUrl) return;

    let active = true;
    void import('@/vendor/qrcode/index.mjs')
      .then(({ toDataURL }) =>
        toDataURL(payUrl, {
          margin: 1,
          width: 240,
          color: { dark: '#0b0e12', light: '#ffffff' },
        }),
      )
      .then((dataUrl) => {
        if (active) setQrState({ url: payUrl, dataUrl, failed: false });
      })
      .catch(() => {
        if (active) setQrState({ url: payUrl, dataUrl: '', failed: true });
      });

    return () => {
      active = false;
    };
  }, [payUrl]);

  // 桌面端等待扫码：用意图令牌轮询，任意渠道支付成功都会返回 paid
  useEffect(() => {
    if (phase !== 'waiting' || !intent) return;

    let active = true;
    let timer: number | undefined;
    const deadline = intent.expiresAt;

    const schedule = () => {
      if (Date.now() >= deadline) {
        setPhase('error');
        setMessage('支付码已过期，请重新生成');
        trackEvent('donate-scan', { status: 'timeout' });
        return;
      }
      timer = window.setTimeout(check, POLL_INTERVAL_MS);
    };

    const check = async () => {
      if (document.hidden) {
        schedule();
        return;
      }
      try {
        const next = await queryDonation(intent.token);
        if (!active) return;
        if (next.status === 'paid') {
          trackEvent('donate-scan', { status: 'paid' });
          setPhase('paid');
          return;
        }
        if (next.status === 'refunded') {
          setMessage('该笔打赏已退款');
          setPhase('error');
          return;
        }
        if (next.status === 'closed') {
          setMessage('订单已关闭，请重新生成支付码');
          setPhase('error');
          trackEvent('donate-scan', { status: 'closed' });
          return;
        }
        if (next.status === 'failed') {
          setMessage('支付失败');
          setPhase('error');
          trackEvent('donate-scan', { status: 'failed' });
          return;
        }
        schedule();
      } catch (error) {
        if (!active) return;
        if (error instanceof DonateError && (error.status === 404 || error.code === 'INVALID_ORDER')) {
          setPhase('error');
          setMessage('支付码已过期，请重新生成');
          return;
        }
        schedule();
      }
    };

    void check();

    return () => {
      active = false;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [phase, intent]);

  const reset = () => {
    requestSeq.current += 1;
    setPhase('idle');
    setIntent(null);
    setQrState(null);
    setMessage('');
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) reset();
    onOpenChange(nextOpen);
  };

  const handleCreate = async () => {
    if (!amountValid) return;

    const seq = ++requestSeq.current;
    setPhase('creating');
    setMessage('');
    trackEvent('donate-intent', { mode: 'single-code' });

    try {
      const next = await createDonationIntent(amount);
      if (seq !== requestSeq.current) return;

      if (environment.isMobile) {
        // 手机直接进入站内收银台，由页面决定 JSAPI / 跳转
        router.push(`/pay?t=${encodeURIComponent(next.token)}`);
        return;
      }

      setIntent(next);
      setPhase('waiting');
    } catch (error) {
      if (seq !== requestSeq.current) return;
      captureException(error, { feature: 'donate-intent' });
      setMessage(error instanceof DonateError ? error.message : '生成支付码失败，请稍后重试');
      setPhase('error');
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        overlayClassName="bg-[#07090c]/65 backdrop-blur-md"
        className="site-dialog-content rounded-2xl border-white/10 bg-[#14171c]/92 p-0 text-white shadow-[0_30px_80px_-24px_rgba(0,0,0,0.85)] outline-none backdrop-blur-xl"
        tabIndex={-1}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          const content = event.currentTarget as HTMLElement | null;
          content?.focus({ preventScroll: true });
        }}
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        <div className="h-px w-full shrink-0 bg-gradient-to-r from-transparent via-[#0295e5]/50 to-transparent" />
        <div className="site-dialog-body">
          <DialogHeader>
            <DialogTitle className="font-playful text-xl tracking-wide text-white/90">
              打赏支持
            </DialogTitle>
            <DialogDescription className="text-white/45">
              感谢你的支持，打赏将用于站点与服务器维护
            </DialogDescription>
          </DialogHeader>

          <div className="mt-4 space-y-4">
            <div>
              <p className="mb-2 text-sm text-white/70">打赏金额（元）</p>
              <Input
                id="donation-amount"
                name="amount"
                type="number"
                inputMode="numeric"
                min={DONATION_MIN_AMOUNT}
                max={DONATION_MAX_AMOUNT}
                step={1}
                value={customAmount}
                disabled={submitting}
                onChange={(event) => setCustomAmount(event.target.value)}
                placeholder={`输入金额（${DONATION_MIN_AMOUNT}–${DONATION_MAX_AMOUNT}）`}
                className="border-white/15 bg-white/5 text-white placeholder:text-white/35 focus-visible:border-[#0295e5] focus-visible:ring-[#0295e5]/20"
              />
            </div>

            {phase === 'waiting' || phase === 'paid' ? (
              <div className="flex flex-col items-center gap-2 rounded-xl border border-white/10 bg-white/5 p-4">
                {phase === 'paid' ? (
                  <>
                    <IconCircleCheck className="size-10 text-[#64c6f4]" />
                    <p className="text-sm text-[#64c6f4]">支付成功，感谢你的支持！</p>
                    <p className="text-xs text-white/40">
                      已收到 ¥{amount.toFixed(2)} 的打赏
                    </p>
                  </>
                ) : (
                  <>
                    {qrDataUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={qrDataUrl}
                        alt="聚合支付二维码"
                        width={240}
                        height={240}
                        className="size-44 rounded-lg bg-white p-1"
                      />
                    ) : qrFailed ? (
                      <div className="flex size-44 flex-col items-center justify-center gap-2 rounded-lg bg-white/10 px-3 text-center">
                        <IconCircleAlert className="size-6 text-[#ff8a8a]" />
                        <span className="text-xs text-white/60">
                          二维码生成失败，请重新生成
                        </span>
                      </div>
                    ) : (
                      <div className="flex size-44 items-center justify-center rounded-lg bg-white/10">
                        <IconLoader className="size-6 animate-spin text-white/50" />
                      </div>
                    )}
                    <p className="flex items-center gap-1.5 text-sm text-white/60">
                      <IconQrCode className="size-4" />
                      打开微信或支付宝扫一扫
                    </p>
                    <p className="flex items-center gap-1 text-xs text-white/35">
                      <IconLoader className="size-3 animate-spin" />
                      支付后自动确认，无需刷新
                    </p>
                  </>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                {message && (
                  <p role="alert" className="text-sm text-[#ff8a8a]">
                    {message}
                  </p>
                )}
                <p className="text-xs leading-relaxed text-white/35">
                  生成一张聚合支付码，微信、支付宝均可扫码，量力而行即可。
                  <br />
                  渠道启用状态与支付方式由收银台识别。
                </p>
              </div>
            )}
          </div>

          <DialogFooter className="mt-4">
            <Button
              type="button"
              variant="ghost"
              className="text-white/60 hover:bg-white/10 hover:text-white"
              onClick={() => handleOpenChange(false)}
            >
              关闭
            </Button>
            {phase === 'paid' ? (
              <Button
                type="button"
                onClick={() => handleOpenChange(false)}
                className="bg-[#0295e5] text-white hover:bg-[#0295e5]/90"
              >
                <IconCircleCheck className="size-4" />
                完成
              </Button>
            ) : (
              <Button
                type="button"
                onClick={handleCreate}
                disabled={!amountValid || submitting}
                className="bg-[#0295e5] text-white shadow-[0_8px_24px_-8px_rgba(2_149_229_0.5)] hover:bg-[#0295e5]/90"
              >
                {phase === 'creating' ? (
                  <>
                    <IconLoader className="size-4 animate-spin" />
                    生成中…
                  </>
                ) : phase === 'waiting' ? (
                  <>
                    <IconLoader className="size-4 animate-spin" />
                    等待支付…
                  </>
                ) : phase === 'error' ? (
                  <>
                    <IconCircleAlert className="size-4" />
                    重新生成
                  </>
                ) : environment.isMobile ? (
                  <>
                    <IconWallet className="size-4" />
                    前往支付
                  </>
                ) : (
                  <>
                    <IconQrCode className="size-4" />
                    生成支付码
                  </>
                )}
              </Button>
            )}
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
};

/* --------------------------- GitHub Pages 聚合码 --------------------------- */

type WalletEnv = 'wechat' | 'alipay' | 'mobile' | 'desktop';

/** 支付环境识别：微信 / 支付宝 / 其他手机浏览器 / 桌面 */
function detectWalletEnv(): WalletEnv {
  if (typeof navigator === 'undefined') return 'desktop';
  const ua = navigator.userAgent;
  if (/MicroMessenger/i.test(ua)) return 'wechat';
  if (/AlipayClient/i.test(ua)) return 'alipay';
  if (/Android|iPhone|iPad|iPod|Mobile|HarmonyOS/i.test(ua)) return 'mobile';
  return 'desktop';
}

/** 移动端各环境的提示文案 */
const MOBILE_HINT: Record<Exclude<WalletEnv, 'desktop'>, string> = {
  wechat: '已识别为微信环境',
  alipay: '已识别为支付宝环境',
  mobile: '已识别为手机浏览器',
};

/** 移动端各环境的支付按钮文案 */
const PAY_LABEL: Record<Exclude<WalletEnv, 'desktop'>, string> = {
  wechat: '使用微信支付',
  alipay: '使用支付宝',
  mobile: '前往支付',
};

/**
 * GitHub Pages 版：使用站长上传的拉卡拉聚合收款码，纯静态、零后端。
 * - 电脑端：把识别出的聚合收银链接生成为二维码，扫码后微信 / 支付宝均可支付；
 * - 移动端：按 UA 识别当前环境（微信 / 支付宝 / 手机浏览器），一键跳转收银台。
 * 到账结果由微信 / 支付宝 App 自行提示，本站不参与确认。
 */
const AggregateDonateDialog: React.FC<IDonateDialogProps> = ({ open, onOpenChange }) => {
  const [env, setEnv] = useState<WalletEnv>('desktop');
  const [qr, setQr] = useState<{ url: string; dataUrl: string; failed: boolean } | null>(null);

  // UA 探测放到客户端：静态导出构建期没有 navigator，避免 hydration 分支漂移
  useEffect(() => {
    if (!open) return;
    const next = detectWalletEnv();
    setEnv(next);
    trackEvent('donate-env', { env: next });
  }, [open]);

  // 桌面端生成聚合收款码：内容即上传收款码的识别结果（微信 / 支付宝通用）
  useEffect(() => {
    if (!open || env !== 'desktop') return;

    let active = true;
    void import('@/vendor/qrcode/index.mjs')
      .then(({ toDataURL }) =>
        toDataURL(DONATION_AGGREGATE_PAY_URL, {
          margin: 1,
          width: 240,
          color: { dark: '#0b0e12', light: '#ffffff' },
        }),
      )
      .then((dataUrl) => {
        if (active) setQr({ url: DONATION_AGGREGATE_PAY_URL, dataUrl, failed: false });
      })
      .catch(() => {
        if (active) setQr({ url: DONATION_AGGREGATE_PAY_URL, dataUrl: '', failed: true });
      });

    return () => {
      active = false;
    };
  }, [open, env]);

  const goPay = () => {
    trackEvent('donate-pay', { env });
    window.location.href = DONATION_AGGREGATE_PAY_URL;
  };

  const openInBrowser = () => {
    trackEvent('donate-pay', { env: 'desktop-newtab' });
    window.open(DONATION_AGGREGATE_PAY_URL, '_blank', 'noopener,noreferrer');
  };

  const qrDataUrl = qr?.url === DONATION_AGGREGATE_PAY_URL ? qr.dataUrl : '';
  const qrFailed = qr?.url === DONATION_AGGREGATE_PAY_URL ? qr.failed : false;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        overlayClassName="bg-[#07090c]/65 backdrop-blur-md"
        className="site-dialog-content rounded-2xl border-white/10 bg-[#14171c]/92 p-0 text-white shadow-[0_30px_80px_-24px_rgba(0,0,0,0.85)] outline-none backdrop-blur-xl"
        tabIndex={-1}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          const content = event.currentTarget as HTMLElement | null;
          content?.focus({ preventScroll: true });
        }}
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        <div className="h-px w-full shrink-0 bg-gradient-to-r from-transparent via-[#0295e5]/50 to-transparent" />
        <div className="site-dialog-body">
          <DialogHeader>
            <DialogTitle className="font-playful text-xl tracking-wide text-white/90">
              打赏支持
            </DialogTitle>
            <DialogDescription className="text-white/45">
              感谢你的支持，打赏将用于站点与服务器维护
            </DialogDescription>
          </DialogHeader>

          <div className="mt-4 space-y-4">
            {env === 'desktop' ? (
              <div className="flex flex-col items-center gap-2 rounded-xl border border-white/10 bg-white/5 p-4">
                {qrDataUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={qrDataUrl}
                    alt="聚合支付二维码"
                    width={240}
                    height={240}
                    className="size-44 rounded-lg bg-white p-1"
                  />
                ) : qrFailed ? (
                  <div className="flex size-44 flex-col items-center justify-center gap-2 rounded-lg bg-white/10 px-3 text-center">
                    <IconCircleAlert className="size-6 text-[#ff8a8a]" />
                    <span className="text-xs text-white/60">
                      二维码生成失败，请点击下方按钮在新窗口打开
                    </span>
                  </div>
                ) : (
                  <div className="flex size-44 items-center justify-center rounded-lg bg-white/10">
                    <IconLoader className="size-6 animate-spin text-white/50" />
                  </div>
                )}
                <p className="flex items-center gap-1.5 text-sm text-white/60">
                  <IconQrCode className="size-4" />
                  打开微信或支付宝扫一扫
                </p>
                <p className="text-xs text-white/35">
                  收款方：张文涛-工作室 · 金额可在付款时填写
                </p>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2 rounded-xl border border-white/10 bg-white/5 p-6 text-center">
                <IconWallet className="size-10 text-[#64c6f4]" />
                <p className="text-sm text-white/70">{MOBILE_HINT[env]}</p>
                <p className="text-xs leading-relaxed text-white/40">
                  点击下方按钮前往收银台，选择微信或支付宝完成打赏，金额可在付款时填写。
                </p>
              </div>
            )}
          </div>

          <DialogFooter className="mt-4">
            <Button
              type="button"
              variant="ghost"
              className="text-white/60 hover:bg-white/10 hover:text-white"
              onClick={() => onOpenChange(false)}
            >
              关闭
            </Button>
            {env === 'desktop' ? (
              <Button
                type="button"
                onClick={openInBrowser}
                className="bg-[#0295e5] text-white shadow-[0_8px_24px_-8px_rgba(2_149_229_0.5)] hover:bg-[#0295e5]/90"
              >
                在浏览器打开
              </Button>
            ) : (
              <Button
                type="button"
                onClick={goPay}
                className="bg-[#0295e5] text-white shadow-[0_8px_24px_-8px_rgba(2_149_229_0.5)] hover:bg-[#0295e5]/90"
              >
                <IconWallet className="size-4" />
                {PAY_LABEL[env]}
              </Button>
            )}
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
};

/**
 * 打赏入口：按部署形态选择实现。
 * - GitHub Pages（无服务端）：聚合收款码，纯静态可用；
 * - 主站 / 本地：保留官方收银台（微信 / 支付宝下单 + 自动确认）。
 */
export const DonateDialog: React.FC<IDonateDialogProps> = (props) =>
  IS_PAGES_DEPLOY ? <AggregateDonateDialog {...props} /> : <OfficialDonateDialog {...props} />;
