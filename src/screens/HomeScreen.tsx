"use client";

/**
 * The engine's home page (engine.eazotel.com with no hotel in the link): find an Eazotel hotel,
 * see your bookings at every Eazotel hotel with one login, or list your own property.
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { isSessionValid, signedIn, signedOut } from "@/store/slices/auth";
import { useMyBookingsQuery, useRegisterMutation, useSearchHotelsQuery, useSendOtpMutation, useVerifyOtpMutation, type OtpSent } from "@/services/api/engineApi";
import { apiErrorCode, apiErrorMessage } from "@/services/api/errors";
import { useT } from "@/i18n/I18nProvider";
import { useFmt } from "@/i18n/format";
import { engineHref } from "@/lib/engine-link";
import { isValidEmail, isValidPhone } from "@/lib/validation";
import { useMoney } from "@/i18n/useMoney";
import { ONBOARDING_URL } from "@/config";
import type { BookingSummary, HotelHit } from "@/types/engine";
import { EazotelLogo, SiteFooter } from "@/components/layout/Shell";
import { LanguageMenu } from "@/components/layout/LanguageMenu";
import { OtpStep } from "@/components/account/OtpStep";
import { Photo } from "@/components/engine/Photo";
import { Button, ButtonLink, Chip } from "@/components/ui/Button";
import { TextField } from "@/components/ui/Form";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Notice, Skeleton } from "@/components/ui/Surface";
import { Reveal } from "@/components/ui/Reveal";
import { STATUS_CHIP } from "./account/MyBookingsScreen";

export function HomeScreen() {
  const t = useT();
  return (
    <div className="flex min-h-dvh flex-col bg-page">
      <header className="sticky top-0 z-40 border-b border-line-soft bg-page/90 backdrop-blur">
        <div className="mx-auto flex w-full max-w-[1280px] items-center gap-4 px-5 py-3 sm:px-8">
          <EazotelLogo href="/" />
          <nav className="ml-6 hidden items-center gap-6 text-[14px] md:flex">
            <a href="#search" className="text-title hover:text-link">
              {t("Find a stay")}
            </a>
            <a href="#bookings" className="text-title hover:text-link">
              {t("My bookings")}
            </a>
          </nav>
          <div className="ml-auto flex items-center gap-3">
            <LanguageMenu />
            <a href={ONBOARDING_URL} target="_blank" rel="noopener noreferrer" className="hidden rounded-lg bg-inverse px-4 py-2.5 text-[13px] font-medium text-on-inverse hover:bg-inverse-raised sm:inline-flex">
              {t("List your property")}
            </a>
          </div>
        </div>
      </header>

      <main id="main" className="flex-1">
        <Hero />
        <Reveal className="mx-auto w-full max-w-[1280px] px-5 py-14 sm:px-8">
          <WhyDirect />
        </Reveal>
        <Reveal className="bg-page-alt">
          <div id="bookings" className="mx-auto w-full max-w-[1280px] scroll-mt-20 px-5 py-14 sm:px-8">
            <GlobalBookings />
          </div>
        </Reveal>
        <Reveal className="mx-auto w-full max-w-[1280px] px-5 py-14 sm:px-8">
          <ListYourProperty />
        </Reveal>
      </main>
      <SiteFooter />
    </div>
  );
}

function Hero() {
  const t = useT();
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  // ask the server after typing pauses
  useEffect(() => {
    const id = setTimeout(() => setQuery(q.trim()), 300);
    return () => clearTimeout(id);
  }, [q]);
  const { data, isFetching, error } = useSearchHotelsQuery({ q: query });

  return (
    <>
      <section id="search" className="relative overflow-hidden bg-inverse text-on-inverse">
        <div aria-hidden className="ez-blob absolute -top-32 -left-24 size-[420px] rounded-full bg-primary/50 blur-3xl" />
        <div aria-hidden className="ez-blob absolute -right-20 -bottom-40 size-[460px] rounded-full bg-[#9c533e]/40 blur-3xl [animation-delay:-6s]" />
        <div className="relative mx-auto flex w-full max-w-[1280px] flex-col gap-7 px-5 py-20 sm:px-8 sm:py-28">
          <p className="ez-tile flex items-center gap-2 text-[13px] tracking-[0.12em] text-white/70 uppercase">
            <Icon name="sparkle" size={14} /> {t("Book direct with the hotel")}
          </p>
          <h1 className="ez-tile max-w-3xl text-[38px] leading-[1.08] font-medium tracking-[-0.02em] [animation-delay:90ms] sm:text-[58px]">
            {t("Find your stay. Book it direct.")}
          </h1>
          <p className="ez-tile max-w-2xl text-[17px] text-white/80 [animation-delay:180ms]">
            {t("Independent hotels, villas and retreats on Eazotel. Their best rate, no booking fee, and the hotel is one message away.")}
          </p>
          <label className="ez-tile flex max-w-2xl items-center gap-3 rounded-2xl bg-white px-5 py-2 text-title [animation-delay:270ms] focus-within:ring-4 focus-within:ring-primary/40">
            <Icon name="search" size={20} className="text-muted" />
            <span className="sr-only">{t("Search a city or property")}</span>
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t("Search a city or property")}
              aria-label={t("Search a city or property")}
              className="min-h-12 w-full bg-transparent text-[16px] outline-none placeholder:text-hint"
            />
            {isFetching ? <Icon name="loader" size={18} className="animate-spin text-muted" /> : null}
          </label>
        </div>
      </section>

      <section aria-label={t("Hotels")} className="mx-auto w-full max-w-[1280px] px-5 pt-10 sm:px-8">
        <h2 className="mb-5 flex items-center gap-2.5 text-[22px] font-medium text-title">
          <span className="grid size-9 place-items-center rounded-full bg-primary-soft text-link">
            <Icon name="building" size={18} />
          </span>
          {query ? t("Stays matching “{q}”", { q: query }) : t("Stays on Eazotel")}
        </h2>
        {error ? (
          <Notice tone="danger">{apiErrorMessage(error)}</Notice>
        ) : !data ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            <Skeleton className="h-72 rounded-2xl" />
            <Skeleton className="h-72 rounded-2xl" />
            <Skeleton className="h-72 rounded-2xl" />
          </div>
        ) : data.length === 0 ? (
          <p className="rounded-xl border border-line-soft p-6 text-body">{t("No hotel matches “{q}”. Try a city name.", { q: query })}</p>
        ) : (
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {data.map((h, i) => (
              <li key={`${h.ndid}-${h.hid}`} className="ez-tile" style={{ animationDelay: `${Math.min(i, 8) * 60}ms` }}>
                <HotelCard hotel={h} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

function HotelCard({ hotel }: { hotel: HotelHit }) {
  const t = useT();
  return (
    <Link href={engineHref("/", { ndid: hotel.ndid, hid: hotel.hid })} className="group flex h-full flex-col overflow-hidden rounded-2xl border border-line-soft bg-card transition-colors hover:border-title">
      <div className="p-2.5 pb-0">
        <Photo photo={hotel.photo} alt={hotel.name} className="aspect-[4/3] w-full" sizes="(min-width: 1024px) 400px, 100vw" rounded="rounded-xl" zoom />
      </div>
      <div className="flex flex-1 items-end justify-between gap-3 p-4">
        <div className="min-w-0">
          <p className="truncate text-[17px] font-medium text-title">{hotel.name}</p>
          {hotel.city ? (
            <p className="flex items-center gap-1 truncate text-[14px] text-muted">
              <Icon name="map-pin" size={14} /> {hotel.city}
            </p>
          ) : null}
        </div>
        <span className="flex shrink-0 items-center gap-1 text-[14px] text-link">
          {t("View rooms")} <Icon name="arrow-right" size={14} className="transition-transform group-hover:translate-x-0.5" />
        </span>
      </div>
    </Link>
  );
}

function WhyDirect() {
  const t = useT();
  const points: { icon: IconName; title: string; text: string }[] = [
    { icon: "tag", title: t("The hotel's best rate"), text: t("You book with the hotel itself. No booking fee, no middleman's markup.") },
    { icon: "shield-check", title: t("Safe payments"), text: t("UPI, cards and netbanking through Razorpay, straight to the hotel. Or pay at the hotel where offered.") },
    { icon: "ticket", title: t("All your bookings in one place"), text: t("One login for every Eazotel hotel: see, print or cancel your stays yourself.") },
  ];
  return (
    <div className="grid gap-5 md:grid-cols-3">
      {points.map((p) => (
        <div key={p.title} className="flex flex-col gap-3 rounded-2xl border border-line-soft p-6">
          <span className="grid size-11 place-items-center rounded-xl bg-primary-soft text-link">
            <Icon name={p.icon} size={20} />
          </span>
          <p className="text-[17px] font-medium text-title">{p.title}</p>
          <p className="text-body">{p.text}</p>
        </div>
      ))}
    </div>
  );
}

/** One login for every Eazotel hotel: a code by email, then the guest's bookings everywhere. */
function GlobalBookings() {
  const t = useT();
  const dispatch = useAppDispatch();
  const session = useAppSelector((s) => s.auth.session);
  const signed = isSessionValid(session);
  return (
    <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
      <div className="flex flex-col gap-3">
        <h2 className="flex items-center gap-2.5 text-[26px] font-medium text-title">
          <span className="grid size-10 place-items-center rounded-full bg-inverse text-on-inverse">
            <Icon name="ticket" size={18} />
          </span>
          {t("Your bookings, at every hotel")}
        </h2>
        <p className="text-body">{t("Log in with the mobile number you booked with. We email you a code; no password to remember.")}</p>
        {signed ? (
          <Button variant="quiet" icon="log-out" onClick={() => dispatch(signedOut())} className="self-start">
            {t("Log out")}
          </Button>
        ) : null}
      </div>
      {signed ? <BookingsEverywhere /> : <GlobalLogin />}
    </div>
  );
}

function BookingsEverywhere() {
  const { charged } = useMoney();
  const t = useT();
  const f = useFmt();
  const { data, isLoading, error, refetch } = useMyBookingsQuery();
  if (isLoading) return <Skeleton className="h-40 rounded-2xl" />;
  if (error)
    return (
      <Notice tone="danger">
        {apiErrorMessage(error)}{" "}
        <button type="button" className="text-link hover:opacity-75" onClick={() => refetch()}>
          {t("Try again")}
        </button>
      </Notice>
    );
  if (!data?.length) return <p className="rounded-2xl border border-line-soft bg-card p-6 text-body">{t("No bookings with this number yet.")}</p>;
  return (
    <ul className="flex flex-col gap-3">
      {data.map((b: BookingSummary) => {
        const chip = STATUS_CHIP[b.status];
        return (
          <li key={b.bookingRef}>
            <Link
              href={b.ndid ? engineHref("/bookings/detail", { ndid: b.ndid, hid: b.hid }, { ref: b.bookingRef }) : "#"}
              className="flex items-center gap-4 rounded-2xl border border-line-soft bg-card p-3 hover:border-title"
            >
              <Photo photo={b.photo} alt={b.propertyName} className="size-20 shrink-0" sizes="80px" rounded="rounded-xl" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-title">{b.propertyName}</p>
                <p className="text-[14px] text-body">
                  {f.range(b.checkIn, b.checkOut)} · {b.guestsLabel}
                </p>
                <p className="text-[13px] text-muted">
                  <span className="font-mono">{b.bookingRef}</span> · {charged(b.total)}
                </p>
              </div>
              <Chip tone={chip.tone}>{t(chip.label)}</Chip>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function GlobalLogin() {
  const t = useT();
  const dispatch = useAppDispatch();
  const [phone, setPhone] = useState("");
  const [needsRegister, setNeedsRegister] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState<(OtpSent & { at: number }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sendOtp, sending] = useSendOtpMutation();
  const [register, registering] = useRegisterMutation();
  const [verifyOtp, verifying] = useVerifyOtpMutation();

  async function send() {
    setError(null);
    if (!isValidPhone(phone)) return setError(t("Enter a valid mobile number."));
    try {
      if (needsRegister) {
        if (name.trim().length < 2 || !isValidEmail(email)) return setError(t("Enter your full name and email."));
        setSent({ ...(await register({ fullName: name.trim(), email: email.trim(), phone, marketing: false }).unwrap()), at: Date.now() });
      } else {
        setSent({ ...(await sendOtp({ phone }).unwrap()), at: Date.now() });
      }
    } catch (err) {
      if (apiErrorCode(err as never) === "GUEST_NOT_FOUND") {
        setNeedsRegister(true);
        setError(t("No booking with this number yet. Add your name and email to create your account."));
      } else setError(apiErrorMessage(err as never));
    }
  }

  async function verify(code: string) {
    setError(null);
    try {
      dispatch(signedIn(await verifyOtp({ phone, code }).unwrap()));
    } catch (err) {
      setError(apiErrorMessage(err as never));
    }
  }

  if (sent) {
    return (
      <OtpStep
        sentTo={sent.sentTo}
        resendAfter={sent.resendAfterSeconds}
        sentAt={sent.at}
        onVerify={verify}
        onResend={send}
        resending={sending.isLoading || registering.isLoading}
        onChangeNumber={() => setSent(null)}
        verifying={verifying.isLoading}
        error={error}
        submitLabel={t("Verify & view bookings")}
      />
    );
  }
  return (
    <form
      className="flex flex-col gap-4 rounded-2xl border border-line-soft bg-card p-6"
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      <TextField label={t("Mobile number")} required type="tel" inputMode="tel" autoComplete="tel" placeholder="+91 98765 43210" value={phone} onChange={(e) => setPhone(e.target.value)} />
      {needsRegister ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label={t("Full name")} required autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
          <TextField label={t("Email address")} required type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
      ) : null}
      {error ? <Notice tone={needsRegister && !sent ? "warning" : "danger"}>{error}</Notice> : null}
      <Button type="submit" size="lg" block loading={sending.isLoading || registering.isLoading} className="ez-shine">
        {needsRegister ? t("Register & get code") : t("Send code")}
      </Button>
    </form>
  );
}

function ListYourProperty() {
  const t = useT();
  return (
    <section className="relative flex flex-col items-start gap-5 overflow-hidden rounded-3xl bg-inverse p-8 text-on-inverse sm:p-12 md:flex-row md:items-center md:justify-between">
      <div aria-hidden className="ez-blob absolute -right-24 -bottom-24 size-80 rounded-full bg-primary/40 blur-3xl" />
      <div className="relative flex max-w-xl flex-col gap-2">
        <p className="flex items-center gap-2 text-[13px] tracking-[0.12em] text-white/70 uppercase">
          <Icon name="building" size={14} /> {t("For hotels")}
        </p>
        <h2 className="text-[28px] leading-tight font-medium sm:text-[34px]">{t("Run a hotel, villa or retreat?")}</h2>
        <p className="text-white/80">{t("Get your own booking engine, website and guest messages with Eazotel. Set it up in minutes.")}</p>
      </div>
      <ButtonLink href={ONBOARDING_URL} external size="lg" iconRight="arrow-right" className="ez-shine relative">
        {t("List your property")}
      </ButtonLink>
    </section>
  );
}
