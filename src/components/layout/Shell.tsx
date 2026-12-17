"use client";

/**
 * Page frame from the booking engine design:
 *   EngineShell header="site"      logo, location switcher, language, currency, Login / Register
 *   EngineShell header="checkout"  logo, the booking steps, and a right slot (secure / rate held)
 *   PlainShell                     before the hotel is known (loading, link problems)
 * and the navy footer. Every block shows only what the hotel has filled in.
 */
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { useEngine, useEngineMaybe } from "@/hooks/useEngine";
import { useAppSelector } from "@/store/hooks";
import { isSessionValid } from "@/store/slices/auth";
import { useT } from "@/i18n/I18nProvider";
import { BRAND_URL, IS_DEMO, ONBOARDING_URL, WHATSAPP_URL } from "@/config";
import { cn } from "@/lib/cn";
import type { Property, SocialKind } from "@/types/engine";
import { Icon, type IconName } from "../ui/Icon";
import { LanguageMenu } from "./LanguageMenu";
import { CurrencyMenu } from "./CurrencyMenu";
import { LocationOverlay } from "../engine/LocationOverlay";
import { BookingAssistant } from "../chat/BookingAssistant";

export function Brand({ name, logoUrl, href, invert = false }: { name: string; logoUrl?: string; href?: string; invert?: boolean }) {
  // a hotel's saved logo can disappear from storage: show its name instead of a broken image
  const [broken, setBroken] = useState(false);
  const content =
    logoUrl && !broken ? (
      // eslint-disable-next-line @next/next/no-img-element -- hotel logos come from the hotel's CDN at any size
      <img
        src={logoUrl}
        alt={name}
        className={cn(
          "w-auto self-start object-contain",
          // on the navy footer the logo sits on a white tile sized to the logo itself
          invert ? "box-content h-14 max-w-[200px] rounded-xl bg-white p-2.5 shadow-sm" : "h-10 max-w-[180px]",
        )}
        onError={() => setBroken(true)}
      />
    ) : (
      <span className={cn("block max-w-[130px] truncate text-lg font-semibold sm:max-w-[220px] sm:text-xl tracking-[-0.01em]", invert ? "text-white" : "text-brand")}>{name}</span>
    );
  return href ? (
    <Link href={href} className="block min-w-0 shrink-0 self-start rounded-sm">
      {content}
    </Link>
  ) : (
    content
  );
}

/** Eazotel's own logo: navy on light backgrounds, light on the navy footer. */
export function EazotelLogo({ tone = "dark", href }: { tone?: "dark" | "light"; href?: string }) {
  const img = (
    // eslint-disable-next-line @next/next/no-img-element -- a small static logo
    <img src={`/brand/eazotel-logo-${tone}.png`} alt="Eazotel" width={136} height={27} className="h-[26px] w-auto max-w-none self-start" />
  );
  return href ? (
    <Link href={href} className="block shrink-0">
      {img}
    </Link>
  ) : (
    img
  );
}

function DemoRibbon() {
  const t = useT();
  if (!IS_DEMO) return null;
  return (
    <div className="bg-overview px-5 py-1.5 text-center text-xs text-body print:hidden">
      {t("Demo data · nothing is booked or charged. Demo login code:")} <b className="font-semibold text-title">123456</b>
    </div>
  );
}

function LocationPill() {
  const { property } = useEngine();
  const t = useT();
  const [open, setOpen] = useState(false);
  if (!property.hasOtherLocations) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="hidden min-h-11 items-center gap-2.5 rounded-full border border-line py-1.5 pr-3.5 pl-3 text-left hover:border-title sm:flex"
      >
        <Icon name="map-pin" size={16} />
        <span className="flex flex-col leading-tight">
          <span className="text-[11px] text-muted">{t("Location")}</span>
          <span className="max-w-[220px] truncate font-medium text-title">
            {property.name}
            {property.city ? ` · ${property.city}` : ""}
          </span>
        </span>
        <Icon name="chevron-down" size={14} />
      </button>
      <button type="button" onClick={() => setOpen(true)} className="flex min-h-10 items-center gap-1.5 rounded-full border border-line px-3 text-sm sm:hidden">
        <Icon name="map-pin" size={15} />
        <span className="max-w-[84px] truncate">{property.city || property.name}</span>
        <Icon name="chevron-down" size={13} />
      </button>
      {open ? <LocationOverlay onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function AccountLinks() {
  const { href } = useEngine();
  const t = useT();
  const session = useAppSelector((s) => s.auth.session);
  if (isSessionValid(session)) {
    const name = session.name?.split(" ")[0] || t("My bookings");
    return (
      <Link href={href("/bookings")} className="flex min-h-10 items-center gap-2 rounded-full border border-line py-1 pr-3 pl-1 hover:border-title">
        <span className="grid size-8 place-items-center rounded-full bg-inverse text-[13px] font-medium text-on-inverse">{name.slice(0, 1).toUpperCase()}</span>
        <span className="hidden text-sm font-medium text-title sm:inline">{name}</span>
      </Link>
    );
  }
  return (
    <>
      <Link href={href("/login")} className="hidden text-sm text-title hover:text-link sm:inline">
        {t("Login")}
      </Link>
      <Link href={href("/register")} className="hidden rounded-lg bg-inverse px-4 py-2.5 text-[13px] font-medium tracking-wide text-on-inverse uppercase hover:bg-inverse-raised sm:inline-flex">
        {t("Register")}
      </Link>
      {/* phones: one account button */}
      <Link href={href("/login")} aria-label={t("Login / Register")} className="grid size-10 place-items-center rounded-full bg-inverse text-on-inverse sm:hidden">
        <Icon name="user" size={18} />
      </Link>
    </>
  );
}

export function EngineShell({
  children,
  header = "site",
  steps,
  headerRight,
  width = "wide",
  tone = "white",
  footer = true,
}: {
  children: ReactNode;
  header?: "site" | "checkout";
  /** the booking steps, shown in a checkout header */
  steps?: ReactNode;
  headerRight?: ReactNode;
  width?: "wide" | "narrow" | "full";
  tone?: "white" | "alt";
  footer?: boolean;
}) {
  const { property, href } = useEngine();
  return (
    <div className={cn("flex min-h-dvh flex-col", tone === "alt" ? "bg-page-alt" : "bg-page")}>
      <DemoRibbon />
      <header className="border-b border-line-soft bg-page print:hidden">
        <div className="mx-auto flex w-full max-w-[1280px] items-center gap-3 px-5 py-3 sm:gap-6 sm:px-8">
          <Brand name={property.name} logoUrl={property.logoUrl} href={href("/")} />
          {header === "site" ? <LocationPill /> : <div className="hidden flex-1 justify-center lg:flex">{steps}</div>}
          <div className="ml-auto flex items-center gap-2 sm:gap-4">
            <LanguageMenu />
            <CurrencyMenu />
            {header === "site" ? (
              <>
                <AccountLinks />
              </>
            ) : (
              headerRight
            )}
          </div>
        </div>
        {header === "checkout" && steps ? <div className="border-t border-line-soft px-5 py-2.5 lg:hidden">{steps}</div> : null}
      </header>
      <main
        id="main"
        className={cn(
          "mx-auto w-full flex-1",
          width === "full" ? "" : width === "wide" ? "max-w-[1280px] px-5 pt-6 pb-16 sm:px-8 sm:pt-8" : "max-w-[880px] px-5 pt-6 pb-16 sm:px-8 sm:pt-8",
        )}
      >
        {children}
      </main>
      {footer ? <SiteFooter property={property} /> : null}
      {/* the AI booking chat: on the hotel's own pages, not during checkout (the demo has a scripted one) */}
      {header === "site" ? <BookingAssistant /> : null}
    </div>
  );
}

export function PlainShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <DemoRibbon />
      <header className="border-b border-line-soft">
        <div className="mx-auto flex w-full max-w-[1280px] items-center justify-between px-5 py-4 sm:px-8">
          <EazotelLogo href="/" />
          <div className="flex items-center gap-2">
            <LanguageMenu />
            <CurrencyMenu />
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-[800px] flex-1 px-5 pt-8 pb-16 sm:px-10 sm:pt-14">{children}</main>
      <SiteFooter />
    </div>
  );
}

const SOCIAL_ICON: Record<SocialKind, IconName> = {
  instagram: "instagram",
  facebook: "facebook",
  youtube: "youtube",
  whatsapp: "whatsapp",
  google: "google",
  tripadvisor: "tripadvisor",
  linkedin: "linkedin",
  twitter: "twitter",
};

function FooterColumn({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3">
      <p className="text-[12px] tracking-[0.08em] text-white/55 uppercase">{title}</p>
      <ul className="flex flex-col gap-2.5 text-[15px]">{children}</ul>
    </div>
  );
}

/** The navy footer: always dark, built from the hotel's data; a link shows only when its page has content. */
export function SiteFooter({ property }: { property?: Property }) {
  const t = useT();
  const engine = useEngineMaybe();
  const href = engine?.href ?? ((path: string) => path);
  const link = "text-white/85 transition-colors hover:text-white";
  const p = property;
  const wa = p?.contact.whatsapp?.replace(/\D/g, "");
  const policies = p?.policyTexts ?? {};
  const online = p ? p.payment.options.some((o) => o !== "hotel") : true;
  const about = p?.overview?.body?.trim() || null;
  return (
    <footer className="bg-inverse text-on-inverse print:hidden">
      <div className="mx-auto grid w-full max-w-[1280px] gap-10 px-5 py-12 sm:grid-cols-2 sm:px-8 lg:grid-cols-[1.4fr_repeat(4,minmax(0,1fr))]">
        <div className="flex flex-col gap-4 sm:col-span-2 lg:col-span-1">
          {p ? <Brand name={p.name} logoUrl={p.logoUrl} invert /> : <EazotelLogo tone="light" />}
          {!p ? <p className="max-w-sm text-[15px] text-white/80">{t("Direct booking engines for independent hotels, villas and retreats.")}</p> : null}
          {about ? <p className="line-clamp-4 max-w-sm text-[15px] leading-relaxed text-white/80">{about}</p> : null}
          {p?.social?.length ? (
            <div className="flex flex-wrap gap-3">
              {p.social.map((s) => (
                <a
                  key={s.kind + s.url}
                  href={s.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={s.kind}
                  className="grid size-11 place-items-center rounded-full border border-inverse-line text-white/90 hover:border-white"
                >
                  <Icon name={SOCIAL_ICON[s.kind]} size={18} />
                </a>
              ))}
            </div>
          ) : null}
        </div>
        {p ? (
          <>
            <FooterColumn title={t("Explore")}>
              <li>
                <Link className={link} href={`${href("/")}#rooms`}>
                  {t("Rooms & rates")}
                </Link>
              </li>
              {p.reviews?.length ? (
                <li>
                  <Link className={link} href={`${href("/")}#reviews`}>
                    {t("Guest reviews")}
                  </Link>
                </li>
              ) : null}
              {p.enquiriesEnabled ? (
                <li>
                  <Link className={link} href={href("/enquiry")}>
                    {t("Group enquiry")}
                  </Link>
                </li>
              ) : null}
            </FooterColumn>
            <FooterColumn title={t("Help")}>
              <li>
                <Link className={link} href={href("/bookings")}>
                  {t("My bookings")}
                </Link>
              </li>
              <li>
                <Link className={link} href={href("/login")}>
                  {t("Login / Register")}
                </Link>
              </li>
            </FooterColumn>
            <FooterColumn title={t("Policies")}>
              {policies.privacy ? (
                <li>
                  <Link className={link} href={href("/policies", { tab: "privacy" })}>
                    {t("Privacy policy")}
                  </Link>
                </li>
              ) : null}
              {policies.terms ? (
                <li>
                  <Link className={link} href={href("/policies", { tab: "terms" })}>
                    {t("Terms & conditions")}
                  </Link>
                </li>
              ) : null}
              {policies.cancellation ? (
                <li>
                  <Link className={link} href={href("/policies", { tab: "cancellation" })}>
                    {t("Cancellation & refund")}
                  </Link>
                </li>
              ) : null}
              <li>
                <Link className={link} href={href("/policies", { tab: "rules" })}>
                  {t("Property rules")}
                </Link>
              </li>
            </FooterColumn>
            <FooterColumn title={t("Contact")}>
              {p.contact.phone ? (
                <li>
                  <a className={link} href={`tel:${p.contact.phone}`}>
                    {p.contact.phone}
                  </a>
                </li>
              ) : null}
              {p.contact.email ? (
                <li>
                  <a className={cn(link, "break-all")} href={`mailto:${p.contact.email}`}>
                    {p.contact.email}
                  </a>
                </li>
              ) : null}
              {wa ? (
                <li>
                  <a className="text-[#4ade80] hover:text-white" href={`${WHATSAPP_URL}/${wa}`} target="_blank" rel="noopener noreferrer">
                    {t("Chat on WhatsApp")}
                  </a>
                </li>
              ) : null}
            </FooterColumn>
          </>
        ) : (
          <>
            <FooterColumn title={t("For guests")}>
              <li>
                <Link className={link} href="/#search">
                  {t("Find a stay")}
                </Link>
              </li>
              <li>
                <Link className={link} href="/#bookings">
                  {t("My bookings")}
                </Link>
              </li>
            </FooterColumn>
            <FooterColumn title={t("For hotels")}>
              <li>
                <a className={link} href={ONBOARDING_URL} target="_blank" rel="noopener noreferrer">
                  {t("List your property")}
                </a>
              </li>
              <li>
                <a className={link} href={BRAND_URL} target="_blank" rel="noopener noreferrer">
                  eazotel.com
                </a>
              </li>
            </FooterColumn>
          </>
        )}
      </div>
      <div className="border-t border-inverse-line">
        <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-3 px-5 py-4 text-[12px] sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <div className="flex flex-wrap items-center gap-2">
            {online
              ? ["VISA", "Mastercard", "RuPay", "UPI"].map((m) => (
                  <span key={m} className="rounded border border-inverse-line px-2 py-1 text-white/80">
                    {m}
                  </span>
                ))
              : null}
            {online ? <span className="ml-1 text-[#4ade80]">✓ {t("100% secured payments")}</span> : null}
          </div>
          <p className="text-white/70">
            {p ? `© ${p.name} · ` : ""}
            <a href={BRAND_URL} target="_blank" rel="noopener noreferrer" className="hover:text-white">
              {t("Powered by Eazotel")}
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
}

/** "← Back to rooms" */
export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="inline-flex items-center gap-1.5 text-sm text-link hover:opacity-75 transition-opacity">
      <Icon name="arrow-left" size={14} />
      {children}
    </Link>
  );
}

export function PageTitle({ eyebrow, children, className, sub }: { eyebrow?: ReactNode; children: ReactNode; className?: string; sub?: ReactNode }) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      {eyebrow ? <p className="text-xs font-medium tracking-wide text-link uppercase">{eyebrow}</p> : null}
      <h1 className="text-[28px] leading-tight font-medium tracking-[-0.02em] text-title sm:text-[32px]">{children}</h1>
      {sub ? <p className="text-[15px] text-muted">{sub}</p> : null}
    </div>
  );
}
