"use client";

/**
 * Design 04 · Checkout and 08 · MobileCheckout: one page for the guest's details, how to pay and
 * the policies, with the navy summary beside it. "Pay" creates the booking with the quote the
 * guest saw (the server prices it again) and an idempotency key, so a double click or a flaky
 * network can never make two bookings; then Razorpay opens. Failed payments come back here
 * with every field still filled.
 */
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { PaymentOption } from "@/types/engine";
import { useEngine } from "@/hooks/useEngine";
import { useCartQuote, useStay } from "@/hooks/useStay";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { bookingConfirmed, bookingCreated, guestUpdated, paymentChosen, termsAccepted } from "@/store/slices/cart";
import { isSessionValid } from "@/store/slices/auth";
import { useCreateBookingMutation } from "@/services/api/engineApi";
import { apiErrorCode, apiErrorMessage } from "@/services/api/errors";
import { paymentGateway } from "@/services/payments/gateway";
import { useT } from "@/i18n/I18nProvider";
import { useFmt } from "@/i18n/format";
import { isValidEmail, isValidGstin, isValidPhone } from "@/lib/validation";
import { formatINR } from "@/lib/money";
import { formatDeadline, tzLabel } from "@/lib/dates";
import { cn } from "@/lib/cn";
import { CheckoutFrame, useBookingFlow } from "@/components/booking/Flow";
import { CheckoutSummary } from "@/components/booking/SummaryCards";
import { BackLink, PageTitle } from "@/components/layout/Shell";
import { Button } from "@/components/ui/Button";
import { Checkbox, RadioCard, SelectField, TextArea, TextField } from "@/components/ui/Form";
import { Card, Notice, Skeleton } from "@/components/ui/Surface";

export function CheckoutScreen() {
  return (
    <CheckoutFrame step="details">
      <Checkout />
    </CheckoutFrame>
  );
}

const DIAL_CODES = ["+91", "+1", "+44", "+971", "+966", "+974", "+65", "+60", "+61", "+64", "+49", "+33", "+34", "+39", "+31", "+41", "+46", "+7", "+81", "+82", "+86", "+852", "+66", "+62", "+63", "+94", "+977", "+880", "+27", "+55"];
const COUNTRIES = [
  "India", "United States", "United Kingdom", "United Arab Emirates", "Saudi Arabia", "Qatar", "Singapore", "Malaysia", "Australia", "New Zealand", "Canada",
  "Germany", "France", "Spain", "Italy", "Netherlands", "Switzerland", "Sweden", "Russia", "Japan", "South Korea", "China", "Hong Kong", "Thailand",
  "Indonesia", "Philippines", "Sri Lanka", "Nepal", "Bangladesh", "South Africa", "Brazil", "Other",
];

type Field = "firstName" | "lastName" | "phone" | "email" | "gstNumber" | "terms";

function newKey(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function splitPhone(phone: string): { dial: string; number: string } {
  const p = phone.trim();
  const dial = [...DIAL_CODES].sort((a, b) => b.length - a.length).find((d) => p.startsWith(d));
  return dial ? { dial, number: p.slice(dial.length).trim() } : { dial: "+91", number: p };
}

function Checkout() {
  const t = useT();
  const f = useFmt();
  const { href, property, ids } = useEngine();
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { hasAddons } = useBookingFlow();
  const stay = useStay();
  const { data: quote, refetch } = useCartQuote();
  const cart = useAppSelector((s) => s.cart);
  const session = useAppSelector((s) => s.auth.session);
  const guest = cart.guest;
  const [createBooking, { isLoading }] = useCreateBookingMutation();
  // errors show once Pay was tried, then update live as the guest fixes each field
  const [tried, setTried] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);
  const [phone, setPhone] = useState(() => splitPhone(guest.phone));
  const [forSomeoneElse, setForSomeoneElse] = useState(guest.otherGuests.length > 0);
  const [gstOpen, setGstOpen] = useState(!!guest.gstNumber);
  const keys = useRef(new Map<string, string>());
  const form = useRef<HTMLDivElement>(null);

  const first = guest.firstName ?? guest.fullName.split(" ")[0] ?? "";
  const last = guest.lastName ?? guest.fullName.split(" ").slice(1).join(" ");
  const plans = quote?.paymentPlans ?? [];
  const plan = plans.find((p) => p.option === cart.payment) ?? plans.find((p) => p.option === "part") ?? plans[0];

  useEffect(() => {
    if (plan && cart.payment !== plan.option) dispatch(paymentChosen(plan.option));
  }, [plan, cart.payment, dispatch]);

  const setName = (patch: { firstName?: string; lastName?: string }) => {
    const firstName = patch.firstName ?? first;
    const lastName = patch.lastName ?? last;
    dispatch(guestUpdated({ firstName, lastName, fullName: `${firstName} ${lastName}`.trim() }));
  };
  const setPhoneParts = (next: { dial?: string; number?: string }) => {
    const p = { ...phone, ...next };
    setPhone(p);
    dispatch(guestUpdated({ phone: p.number ? `${p.dial} ${p.number}` : "" }));
  };

  function check(): Partial<Record<Field, string>> {
    const found: Partial<Record<Field, string>> = {};
    if (first.trim().length < 1) found.firstName = t("Enter the first name.");
    if (last.trim().length < 1) found.lastName = t("Enter the last name.");
    if (!isValidPhone(guest.phone)) found.phone = t("Enter a valid mobile number.");
    if (!isValidEmail(guest.email)) found.email = t("Enter an email address like name@example.com.");
    if (guest.gstNumber?.trim() && !isValidGstin(guest.gstNumber)) found.gstNumber = t("A GSTIN has 15 characters, like 08ABCDE1234F1Z5.");
    if (!cart.acceptedTerms) found.terms = t("Please accept the property rules and cancellation policy.");
    return found;
  }
  const errors = tried ? check() : {};

  function validate(): boolean {
    setTried(true);
    if (Object.keys(check()).length) {
      requestAnimationFrame(() => form.current?.querySelector<HTMLElement>("[aria-invalid='true']")?.focus());
      return false;
    }
    return true;
  }

  async function pay() {
    if (!quote || !plan || !validate()) return;
    setProblem(null);
    const keyId = `${quote.quoteToken}|${plan.option}`;
    if (!keys.current.has(keyId)) keys.current.set(keyId, newKey());
    try {
      const res = await createBooking({ hid: ids.hid, quoteToken: quote.quoteToken, paymentOption: plan.option, guest, idempotencyKey: keys.current.get(keyId)! }).unwrap();
      dispatch(bookingCreated({ ref: res.bookingRef, token: res.accessToken }));
      if (!res.payment) {
        dispatch(bookingConfirmed());
        router.push(href("/book/confirmation"));
        return;
      }
      setOpening(true);
      const outcome = await paymentGateway().open(res.payment, {
        bookingRef: res.bookingRef,
        propertyName: property.name,
        guest: { name: guest.fullName, email: guest.email, phone: guest.phone },
      });
      setOpening(false);
      if (outcome === "submitted") router.push(href("/book/processing"));
      else if (outcome === "dismissed") setProblem(t("The payment wasn't completed, so your booking isn't confirmed yet. You can try again."));
      else setProblem(t("We couldn't open the secure payment window. Check your connection and try again."));
    } catch (err) {
      setOpening(false);
      const code = apiErrorCode(err as never);
      if (code === "PRICE_CHANGED" || code === "QUOTE_EXPIRED") refetch();
      setProblem(apiErrorMessage(err as never));
    }
  }

  const busy = isLoading || opening;
  const payLabel = !plan ? t("Pay securely") : plan.payNow > 0 ? t("Pay {amount} securely", { amount: formatINR(plan.payNow) }) : t("Confirm booking · pay at the property");
  const c = quote?.cancellation;
  const online = property.payment.options.some((o) => o !== "hotel");

  const optionText = (o: PaymentOption, payNow: number, due: number) =>
    o === "full"
      ? { title: t("Pay in full now"), detail: t("Nothing to pay at check-in") }
      : o === "part"
        ? { title: t("Pay {p}% now, rest at check-in", { p: property.payment.partPercent ?? 25 }), detail: t("Lock the room for {now} · {due} at the property", { now: formatINR(payNow), due: formatINR(due) }) }
        : { title: t("Pay at property"), detail: t("Nothing to pay now · {due} at check-in", { due: formatINR(due) }) };

  return (
    <div className="flex flex-col items-start gap-8 lg:flex-row">
      <div ref={form} className="flex w-full min-w-0 flex-1 flex-col gap-5">
        <BackLink href={hasAddons ? href("/book/addons") : `${href("/")}#rooms`}>{hasAddons ? t("Back to add-ons") : t("Back to rooms")}</BackLink>
        <PageTitle>{t("Your details & payment")}</PageTitle>

        {/* phones: the stay and total in one line */}
        {quote && stay.checkIn && stay.checkOut ? (
          <div className="flex items-center justify-between gap-3 rounded-xl bg-inverse px-5 py-3.5 text-on-inverse lg:hidden">
            <span className="truncate">
              {property.name} · {f.day(stay.checkIn)}–{f.day(stay.checkOut)}
            </span>
            <span className="font-medium tabular-nums">{formatINR(quote.total)}</span>
          </div>
        ) : null}

        {!isSessionValid(session) ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-primary-soft px-4 py-3 text-[14px]">
            <span className="text-title">
              {t("Booking as a guest.")} <span className="text-body">{t("Log in to fill your details faster.")}</span>
            </span>
            <Link href={href("/login", { next: "/book/checkout" })} className="text-link hover:opacity-75 transition-opacity">
              {t("Log in with a code")}
            </Link>
          </div>
        ) : null}

        <Card className="flex flex-col gap-4">
          <h2 className="text-lg font-medium text-title">1 · {t("Primary guest")}</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label={t("First name")} required autoComplete="given-name" value={first} onChange={(e) => setName({ firstName: e.target.value })} error={errors.firstName} />
            <TextField label={t("Last name")} required autoComplete="family-name" value={last} onChange={(e) => setName({ lastName: e.target.value })} error={errors.lastName} />
            <div className="flex flex-col gap-1.5">
              <span className="text-[13px] text-body">
                {t("Mobile (WhatsApp)")} <span aria-hidden>*</span>
              </span>
              <div className="flex gap-2">
                <select
                  aria-label={t("Country code")}
                  value={phone.dial}
                  onChange={(e) => setPhoneParts({ dial: e.target.value })}
                  className="min-h-11 rounded-lg border border-line bg-field px-2 text-[14px] text-title"
                >
                  {DIAL_CODES.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
                <input
                  aria-label={t("Mobile number")}
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel-national"
                  value={phone.number}
                  onChange={(e) => setPhoneParts({ number: e.target.value })}
                  aria-invalid={!!errors.phone || undefined}
                  placeholder="98XXX XXXXX"
                  className={cn("min-h-11 min-w-0 flex-1 rounded-lg border bg-field px-3.5 text-[14px] text-title outline-none focus:border-primary", errors.phone ? "border-danger-text" : "border-line")}
                />
              </div>
              {errors.phone ? <p className="text-[13px] text-danger-text">{errors.phone}</p> : null}
            </div>
            <TextField label={t("Email")} required type="email" autoComplete="email" value={guest.email} onChange={(e) => dispatch(guestUpdated({ email: e.target.value }))} error={errors.email} />
            <SelectField
              label={t("Country of residence")}
              value={guest.country ?? "India"}
              onChange={(e) => dispatch(guestUpdated({ country: e.target.value }))}
              options={COUNTRIES.map((c) => ({ value: c, label: c }))}
            />
            <SelectField
              label={t("Estimated arrival")}
              value={guest.arrivalTime ?? ""}
              onChange={(e) => dispatch(guestUpdated({ arrivalTime: e.target.value }))}
              options={[
                { value: "", label: t("I don't know yet") },
                ...Array.from({ length: 12 }, (_, i) => {
                  const h = (Number(property.policies.checkInTime.split(":")[0]) - 2 + i + 24) % 24;
                  const a = `${String(h).padStart(2, "0")}:00`;
                  const b = `${String((h + 1) % 24).padStart(2, "0")}:00`;
                  const label = `${f.time(a)} – ${f.time(b)}`;
                  return { value: label, label };
                }),
              ]}
            />
          </div>
          <Checkbox
            checked={forSomeoneElse}
            onChange={(v) => {
              setForSomeoneElse(v);
              if (!v) dispatch(guestUpdated({ otherGuests: [] }));
            }}
          >
            {t("I'm booking for someone else")}
          </Checkbox>
          {forSomeoneElse ? (
            <TextField label={t("Guest's full name")} value={guest.otherGuests[0] ?? ""} onChange={(e) => dispatch(guestUpdated({ otherGuests: e.target.value ? [e.target.value] : [] }))} />
          ) : null}
          <TextArea
            label={t("Special requests")}
            optional
            rows={3}
            maxLength={500}
            value={guest.specialRequests ?? ""}
            onChange={(e) => dispatch(guestUpdated({ specialRequests: e.target.value }))}
            placeholder={t("Celebrating something? Travelling with a pet? Tell the host.")}
          />
          <details open={gstOpen} onToggle={(e) => setGstOpen((e.target as HTMLDetailsElement).open)} className="border-t border-line-soft pt-3">
            <summary className="cursor-pointer text-[15px] text-title">{t("Need a GST invoice?")}</summary>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <TextField label={t("Company name")} autoComplete="organization" value={guest.companyName ?? ""} onChange={(e) => dispatch(guestUpdated({ companyName: e.target.value }))} />
              <TextField
                label={t("GST number")}
                value={guest.gstNumber ?? ""}
                maxLength={15}
                onChange={(e) => dispatch(guestUpdated({ gstNumber: e.target.value.toUpperCase() }))}
                error={errors.gstNumber}
              />
            </div>
          </details>
        </Card>

        <Card className="flex flex-col gap-3">
          <h2 className="text-lg font-medium text-title">2 · {t("How would you like to pay?")}</h2>
          {quote ? (
            <fieldset className="flex flex-col gap-3">
              <legend className="sr-only">{t("Payment option")}</legend>
              {plans.map((p) => {
                const text = optionText(p.option, p.payNow, p.dueAtHotel);
                return (
                  <RadioCard
                    key={p.option}
                    name="payment"
                    value={p.option}
                    checked={plan?.option === p.option}
                    onSelect={(v) => dispatch(paymentChosen(v as PaymentOption))}
                    title={text.title}
                    detail={text.detail}
                    aside={formatINR(p.option === "hotel" ? p.dueAtHotel : p.payNow)}
                  />
                );
              })}
            </fieldset>
          ) : (
            <Skeleton className="h-32 rounded-xl" />
          )}
          {online ? (
            <p className="flex flex-wrap items-center gap-2 text-[13px] text-muted">
              {t("Pay with")}
              {["UPI", "Cards", "Netbanking", "Wallets"].map((m) => (
                <span key={m} className="rounded-md border border-line px-2 py-1 text-title">
                  {t(m)}
                </span>
              ))}
              · {t("secured by Razorpay")}
            </p>
          ) : null}
        </Card>

        <Card className="flex flex-col gap-4">
          <h2 className="text-lg font-medium text-title">3 · {t("Policies")}</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            {c?.refundable && c.freeUntil ? (
              <>
                <div className="rounded-lg bg-success-soft p-3 text-[13px] text-title">
                  <p className="font-medium">{t("Free cancellation till {date}", { date: formatDeadline(c.freeUntil, property.timezone) + tzLabel(property.timezone) })}</p>
                  <p className="text-body">{t("Full refund of the amount paid")}</p>
                </div>
                <div className="rounded-lg bg-overview p-3 text-[13px] text-title">
                  <p className="font-medium">{t("After that")}</p>
                  <p className="text-body">{c.chargeAfterDeadline ? t("One night is charged ({amount})", { amount: formatINR(c.chargeAfterDeadline) }) : c.text}</p>
                </div>
              </>
            ) : (
              <div className="rounded-lg bg-overview p-3 text-[13px] text-title sm:col-span-2">
                <p className="font-medium">{t("Cancellation")}</p>
                <p className="text-body">{c?.text ?? t("As per the hotel's policy.")}</p>
              </div>
            )}
            <div className="rounded-lg bg-chip p-3 text-[13px] text-title">
              <p className="font-medium">{t("At check-in")}</p>
              <p className="text-body">{t("Govt. photo ID for all adults")}</p>
            </div>
          </div>
          <Checkbox checked={cart.acceptedTerms} onChange={(v) => dispatch(termsAccepted(v))} error={errors.terms} name="terms">
            {t("I agree to the property rules, cancellation policy and")}{" "}
            <Link href={href("/policies", { tab: property.policyTexts?.terms ? "terms" : "rules" })} target="_blank" className="text-link hover:opacity-75 transition-opacity">
              {t("terms")}
            </Link>
            .
          </Checkbox>
        </Card>

        {problem ? <Notice tone="danger">{problem}</Notice> : null}
        <Button size="lg" block onClick={pay} loading={busy} disabled={!plan}>
          {payLabel}
        </Button>
        <p className="text-center text-[12px] text-muted">
          {online ? t("Razorpay opens over this page. If payment fails, you return here with your details saved.") : t("Your booking is confirmed at once. Pay at the property.")}
        </p>
      </div>

      <div className="hidden w-[384px] shrink-0 lg:sticky lg:top-6 lg:block">
        <CheckoutSummary plan={plan} />
      </div>
    </div>
  );
}
