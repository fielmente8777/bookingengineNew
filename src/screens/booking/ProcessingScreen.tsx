"use client";

/**
 * Design screens 28 · Payment processing and 29 · Payment failed.
 * Asks the server for the booking's status every 2 seconds. The booking is confirmed only
 * when the server says so (it asks the hotel's Razorpay account itself).
 */
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useEngine } from "@/hooks/useEngine";
import { useCartQuote } from "@/hooks/useStay";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { bookingConfirmed } from "@/store/slices/cart";
import { useGetBookingByTokenQuery, useRetryPaymentMutation } from "@/services/api/engineApi";
import { apiErrorMessage } from "@/services/api/errors";
import { paymentGateway } from "@/services/payments/gateway";
import { useMoney } from "@/i18n/useMoney";
import { EngineShell } from "@/components/layout/Shell";
import { Steps } from "@/components/booking/Flow";
import { useT } from "@/i18n/I18nProvider";
import { StateScreen } from "@/components/engine/StateScreen";
import { Notice, PriceRow, Spinner } from "@/components/ui/Surface";
import { Button } from "@/components/ui/Button";

const GIVE_UP_MS = 3 * 60_000;

export function ProcessingScreen() {
  const { charged } = useMoney();
  const t = useT();
  const { href, property } = useEngine();
  const router = useRouter();
  const dispatch = useAppDispatch();
  const last = useAppSelector((s) => s.cart.lastBooking);
  const cart = useAppSelector((s) => s.cart);
  const { data: quote } = useCartQuote();
  const [startedAt, setStartedAt] = useState(() => Date.now());
  const [tooLong, setTooLong] = useState(false);
  const [retry, retryState] = useRetryPaymentMutation();
  const [retryProblem, setRetryProblem] = useState<string | null>(null);

  const pending = !tooLong;
  const { data: booking, error } = useGetBookingByTokenQuery(last ?? { ref: "", token: "" }, {
    skip: !last,
    pollingInterval: pending ? 2000 : 0,
    skipPollingIfUnfocused: false,
  });
  const status = booking?.status;

  useEffect(() => {
    if (status === "confirmed") {
      dispatch(bookingConfirmed());
      router.replace(href("/book/confirmation"));
    }
  }, [status, dispatch, router, href]);

  useEffect(() => {
    if (status !== "pending_payment" && status !== undefined) return;
    const t = setTimeout(() => setTooLong(true), Math.max(0, GIVE_UP_MS - (Date.now() - startedAt)));
    return () => clearTimeout(t);
  }, [status, startedAt]);

  const attempted = quote?.paymentPlans.find((p) => p.option === cart.payment)?.payNow;

  async function retryPayment() {
    if (!last) return;
    setRetryProblem(null);
    try {
      const order = await retry(last).unwrap();
      const outcome = await paymentGateway().open(order, {
        bookingRef: last.ref,
        propertyName: property.name,
        guest: { name: cart.guest.fullName, email: cart.guest.email, phone: cart.guest.phone },
      });
      if (outcome === "submitted") {
        setTooLong(false);
        setStartedAt(Date.now());
      } else if (outcome === "unavailable") setRetryProblem(t("We couldn't open the secure payment window. Check your connection and try again."));
    } catch (err) {
      setRetryProblem(apiErrorMessage(err as never));
    }
  }

  let content: React.ReactNode;
  if (!last) {
    content = (
      <StateScreen
        icon="info"
        chip={t("No payment in progress")}
        title={t("There's no payment to check here.")}
        body={t("If you've just paid, your booking will appear in My bookings once it's confirmed.")}
        actions={[
          { label: t("Check my bookings"), icon: "ticket", href: href("/bookings") },
          { label: t("Plan a stay"), icon: "search", href: href("/") },
        ]}
      />
    );
  } else if (status === "payment_failed") {
    content = (
      <StateScreen
        icon="x-circle"
        chip={t("Payment failed")}
        chipTone="danger"
        title={attempted ? t("{amount} didn't go through", { amount: charged(attempted) }) : t("Your payment didn't go through.")}
        body={t("Your booking is not confirmed yet. If money left your account, it is refunded automatically by your bank.")}
        footnote={t("Your details are saved. Retry, or go back and choose another way to pay.")}
        actions={[
          { label: t("Retry payment"), icon: "refresh", onClick: retryPayment, loading: retryState.isLoading },
          { label: t("Back to checkout"), icon: "card", href: href("/book/checkout") },
          ...(property.contact.phone ? [{ label: t("Call the hotel"), icon: "phone" as const, href: `tel:${property.contact.phone}`, external: true }] : []),
        ]}
      >
                {retryProblem ? <Notice tone="danger">{retryProblem}</Notice> : null}
      </StateScreen>
    );
  } else if (status === "cancelled" || status === "expired") {
    content = (
      <StateScreen
        icon="clock"
        chip={t("Session ended")}
        title={t("This booking wasn't completed.")}
        body={t("The time to pay ran out, so the rooms were released. No booking has been confirmed. If money was debited, it will be refunded automatically.")}
        actions={[{ label: t("Search again"), icon: "search", href: href("/") }]}
      />
    );
  } else if (error && !booking) {
    content = (
      <StateScreen
        icon="wifi-off"
        chip={t("Connection issue")}
        chipTone="danger"
        title={t("We can't check your payment right now.")}
        body={t("Please don't pay again. Your booking will appear in My bookings once the payment is confirmed.")}
        actions={[{ label: t("Check my bookings"), icon: "ticket", href: href("/bookings") }]}
      />
    );
  } else {
    content = (
      <StateScreen
        icon="lock"
        chip={t("Processing payment")}
        title={t("Confirming your payment…")}
        body={
          <>
            <p>{t("Please keep this page open. Do not refresh or pay again while we check your payment.")}</p>
            <p className="mt-2 text-[13px] text-muted">{t("Your booking is confirmed only when you see a booking ID.")}</p>
          </>
        }
      >
        {attempted ? <PriceRow label={t("Amount")} value={charged(attempted)} strong /> : null}
        {tooLong ? (
          <Notice tone="warning" title={t("This is taking longer than usual")}>
            <p>{t("Please don't pay again. We'll email you as soon as the payment is confirmed.")}</p>
            <div className="mt-3">
              <Button variant="soft" size="sm" onClick={() => { setTooLong(false); setStartedAt(Date.now()); }}>
                {t("Check again")}
              </Button>
            </div>
          </Notice>
        ) : (
          <Button size="lg" block disabled icon="loader">
            <span className="flex items-center gap-2">
              {t("Processing…")} <Spinner size={16} label="" />
            </span>
          </Button>
        )}
      </StateScreen>
    );
  }

  return (
    <EngineShell header="checkout" steps={<Steps current="details" />} tone="alt" width="narrow" footer={false}>
      {content}
    </EngineShell>
  );
}
