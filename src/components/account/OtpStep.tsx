"use client";

/** "Verify your number": the 6-digit code, a resend countdown and "Change number". */
import { useEffect, useState } from "react";
import { useT } from "@/i18n/I18nProvider";
import { Button } from "../ui/Button";
import { Card, CardTitle, Notice, OtpInput } from "../ui/Surface";

/** Seconds left before "Resend" is allowed, counted from when the code was sent. */
export function useCountdown(seconds: number, sentAt: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return Math.max(0, seconds - Math.floor((now - sentAt) / 1000));
}

export function OtpStep({
  title,
  sentTo,
  resendAfter,
  sentAt,
  onVerify,
  onResend,
  onChangeNumber,
  verifying,
  resending,
  error,
  submitLabel,
  children,
}: {
  title?: string;
  sentTo: string;
  resendAfter: number;
  sentAt: number;
  onVerify: (code: string) => void;
  onResend: () => void;
  onChangeNumber?: () => void;
  verifying: boolean;
  resending?: boolean;
  error?: string | null;
  submitLabel: string;
  children?: React.ReactNode;
}) {
  const t = useT();
  const [code, setCode] = useState("");
  const left = useCountdown(resendAfter, sentAt);
  return (
    <Card className="flex flex-col gap-5">
      <CardTitle className="sm:text-xl">{title ?? t("Enter your code")}</CardTitle>
      <p className="text-[15px] text-body">{t("Enter the 6-digit code sent to {to}.", { to: sentTo })}</p>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (code.length === 6) onVerify(code);
        }}
      >
        <OtpInput label={t("One-time passcode")} value={code} onChange={setCode} error={error} autoFocus />
        <p className="flex flex-wrap gap-1 text-[13px] text-link">
          {left > 0 ? (
            <span className="tabular-nums">{t("Resend code in {time}", { time: `00:${String(left).padStart(2, "0")}` })}</span>
          ) : (
            <button type="button" className="font-medium hover:opacity-75 transition-opacity disabled:text-hint" onClick={onResend} disabled={resending}>
              {t("Resend code")}
            </button>
          )}
          {onChangeNumber ? (
            <>
              <span aria-hidden>·</span>
              <button type="button" className="font-medium hover:opacity-75 transition-opacity" onClick={onChangeNumber}>
                {t("Change number")}
              </button>
            </>
          ) : null}
        </p>
        {children}
        <Button type="submit" size="lg" block loading={verifying} disabled={code.length !== 6}>
          {submitLabel}
        </Button>
      </form>
      <p className="text-[13px] text-muted">{t("Codes work for 10 minutes. Never share your code.")}</p>
    </Card>
  );
}

export function FormError({ message }: { message: string | null }) {
  return message ? <Notice tone="danger">{message}</Notice> : null;
}
