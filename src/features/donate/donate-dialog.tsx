'use client';

import React, { useEffect, useState } from 'react';

import {
  IconCircleAlert,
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

import { DONATION_AGGREGATE_PAY_URL } from '@/config/site';

interface IDonateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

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
 * 打赏弹窗：使用站长上传的拉卡拉聚合收款码，纯静态、零后端。
 * - 电脑端：把识别出的聚合收银链接生成为二维码，扫码后微信 / 支付宝均可支付；
 * - 移动端：按 UA 识别当前环境（微信 / 支付宝 / 手机浏览器），一键跳转收银台。
 * 到账结果由微信 / 支付宝 App 自行提示，本站不参与确认。
 */
export const DonateDialog: React.FC<IDonateDialogProps> = ({ open, onOpenChange }) => {
  // 弹窗由首页按需挂载（SSR 阶段不会渲染），UA 在首次 render 直接取即可，
  // 不必等 effect，也就不会多一轮「先 desktop 再改」的级联渲染。
  const [env] = useState<WalletEnv>(detectWalletEnv);
  const [qr, setQr] = useState<{ url: string; dataUrl: string; failed: boolean } | null>(null);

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
    window.location.href = DONATION_AGGREGATE_PAY_URL;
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
                      二维码生成失败，请刷新后重试
                    </span>
                  </div>
                ) : (
                  <div className="flex size-44 items-center justify-center rounded-lg bg-white/10">
                    <IconLoader className="size-6 animate-spin text-white/50" />
                  </div>
                )}
                <p className="flex items-center gap-1.5 text-sm text-white/60">
                  <IconQrCode className="size-4" />
                  请使用手机微信或支付宝扫一扫
                </p>
                <p className="text-xs text-white/35">
                  电脑端仅支持手机扫码支付 · 金额可在付款时填写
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
            {env !== 'desktop' && (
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
