"use client";

/** Downloads the PDF invoice of what the guest paid online. */
import { useState } from "react";
import { API_URL, IS_DEMO } from "@/config";
import { useT } from "@/i18n/I18nProvider";
import { useAppSelector } from "@/store/hooks";
import { Button } from "@/components/ui/Button";

/** `token`: the access token of a booking just made; without it the signed-in guest's session is used. */
export function InvoiceButton({ bookingRef, token }: { bookingRef: string; token?: string }) {
  const t = useT();
  const ids = useAppSelector((s) => s.engine.ids);
  const session = useAppSelector((s) => s.auth.session);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  async function download() {
    if (IS_DEMO) return window.print();
    setLoading(true);
    setFailed(false);
    try {
      const params = new URLSearchParams({ ndid: ids?.ndid ?? "all", ...(token ? { token } : {}) });
      const path = `${token ? "bookings" : "guest/bookings"}/${encodeURIComponent(bookingRef)}/invoice`;
      const res = await fetch(`${API_URL}/api/v1/public/${path}?${params}`, {
        headers: !token && session ? { authorization: `Bearer ${session.token}` } : {},
        signal: AbortSignal.timeout(20_000),
      });
      if (!res.ok) throw new Error(`invoice: ${res.status}`);
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = `invoice-${bookingRef}.pdf`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col gap-2 print:hidden">
      <Button variant="outline" size="lg" block icon="download" loading={loading} onClick={download}>
        {t("Download invoice")}
      </Button>
      {failed ? (
        <p role="alert" className="text-[13px] text-danger-text">
          {t("We couldn't download the invoice. Please try again.")}
        </p>
      ) : null}
    </div>
  );
}
