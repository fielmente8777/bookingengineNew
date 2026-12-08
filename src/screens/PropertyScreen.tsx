"use client";

/**
 * Design 01 · Main (desktop) and 06 · MobileProperty: photo band, the hotel, "Choose your stay"
 * with the navy booking summary beside it, reviews, map, property rules. Every section shows
 * only when the hotel has that content (no photos, no reviews, no map: those blocks are gone).
 */
import { useState } from "react";
import { useEngine } from "@/hooks/useEngine";
import { useT } from "@/i18n/I18nProvider";
import { useFmt } from "@/i18n/format";
import { cn } from "@/lib/cn";
import { EngineShell } from "@/components/layout/Shell";
import { RoomsSection } from "@/components/engine/RoomsSection";
import { MobileTotalBar, StaySearchCard, StayStrip } from "@/components/booking/SummaryCards";
import { GalleryOverlay } from "@/components/engine/GalleryOverlay";
import { Photo } from "@/components/engine/Photo";
import { ButtonLink } from "@/components/ui/Button";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Reveal } from "@/components/ui/Reveal";

export function PropertyScreen() {
  const t = useT();
  const { property, href } = useEngine();
  const [gallery, setGallery] = useState<number | null>(null);
  const photos = property.photos;
  const reviews = property.reviews ?? [];
  // the map block shows only when the hotel has set a map; otherwise the address links to directions
  const hasMap = !!property.mapEmbedUrl;
  const directions = property.location?.mapsUrl;

  return (
    <EngineShell width="full">
      <PhotoBand onOpen={setGallery} />

      <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-12 px-5 pt-6 pb-16 sm:px-8 sm:pt-8">
        <div className="flex flex-col items-start gap-10 lg:flex-row">
          <div className="flex w-full min-w-0 flex-1 flex-col gap-6">
            {property.category || property.highlights?.length ? (
              <div className="flex flex-wrap gap-2">
                {property.category ? <span className="rounded-md border border-line px-2.5 py-1 text-[12px] font-medium uppercase">{property.category}</span> : null}
                {property.payment.options.some((o) => o !== "hotel") ? (
                  <span className="rounded-md border border-primary px-2.5 py-1 text-[12px] text-link">{t("Instant booking")}</span>
                ) : null}
              </div>
            ) : null}

            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex flex-col gap-1.5">
                <h1 className="text-[28px] font-medium tracking-[-0.5px] text-title sm:text-[34px]">{property.name}</h1>
                {property.address ? (
                  <p className="flex flex-wrap items-center gap-x-1.5 text-body">
                    <Icon name="map-pin" size={15} className="shrink-0 text-muted" />
                    {property.address}
                    {hasMap ? (
                      <>
                        {" · "}
                        <a href="#map" className="text-link hover:opacity-75 transition-opacity">
                          {t("Show on map")}
                        </a>
                      </>
                    ) : directions ? (
                      <>
                        {" · "}
                        <a href={directions} target="_blank" rel="noopener noreferrer" className="text-link hover:opacity-75 transition-opacity">
                          {t("Get directions")}
                        </a>
                      </>
                    ) : null}
                  </p>
                ) : null}
              </div>
              {reviews.length ? (
                <a href="#reviews" className="rounded-md bg-success px-2.5 py-1.5 text-[13px] font-medium text-white">
                  ★ {t("{n} reviews", { n: reviews.length })}
                </a>
              ) : null}
            </div>

            {property.highlights?.length ? (
              <ul className="flex flex-wrap gap-2">
                {property.highlights.map((h) => (
                  <li key={h} className="flex items-center gap-1.5 rounded-md bg-chip px-3 py-2 text-title">
                    <Icon name="sparkle" size={14} className="text-warning" />
                    {h}
                  </li>
                ))}
              </ul>
            ) : null}

            {property.offers?.length ? <Offers offers={property.offers} /> : null}

            {property.overview ? (
              <section className="rounded-xl border border-overview-line bg-overview px-5 py-5">
                <h2 className="mb-2 flex items-center gap-2 text-lg font-medium text-title">
                  <Icon name="sparkle" size={18} className="text-warning" />
                  {t("Overview")}
                </h2>
                <p className="whitespace-pre-line text-[#3a3a40]">{property.overview.body}</p>
              </section>
            ) : null}

            <div className="lg:hidden">
              <StayStrip />
            </div>

            <RoomsSection />
          </div>

          <div className="hidden w-[384px] shrink-0 lg:sticky lg:top-6 lg:block">
            <StaySearchCard />
          </div>
        </div>

        {reviews.length ? (
          <Reveal>
            <Reviews />
          </Reveal>
        ) : null}
        {hasMap ? (
          <Reveal>
            <FindUs />
          </Reveal>
        ) : null}
        <Reveal>
          <PropertyRules />
        </Reveal>

        {property.enquiriesEnabled ? (
          <section className="flex flex-col items-start justify-between gap-4 rounded-[14px] border border-line-soft p-6 sm:flex-row sm:items-center">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-medium text-title">
                <Icon name="users" size={18} />
                {t("Travelling as a group?")}
              </h2>
              <p className="text-body">{t("For group stays and corporate travel, share your requirements with the hotel.")}</p>
            </div>
            <ButtonLink href={href("/enquiry")} variant="outline" icon="briefcase">
              {t("Send an enquiry")}
            </ButtonLink>
          </section>
        ) : null}
      </div>

      <MobileTotalBar />
      {gallery !== null ? <GalleryOverlay open onClose={() => setGallery(null)} photos={photos} title={property.name} start={gallery} /> : null}
    </EngineShell>
  );
}

/** Up to five photos, edge to edge, in the design's band; fewer photos, a simpler band; none, no band. */
function PhotoBand({ onOpen }: { onOpen: (i: number) => void }) {
  const t = useT();
  const { property } = useEngine();
  const photos = property.photos;
  if (!photos.length) return null;
  const tile = (i: number, className: string, sizes: string, order: number, main = false) =>
    photos[i] ? (
      <button
        key={i}
        type="button"
        onClick={() => onOpen(i)}
        style={{ animationDelay: `${order * 90}ms` }}
        className={cn("ez-tile group relative block overflow-hidden", main && "ez-drift", className)}
        aria-label={t("Open photo {n}", { n: i + 1 })}
      >
        <Photo photo={photos[i]} alt={photos[i].caption ?? property.name} className="h-full w-full" sizes={sizes} priority={main} rounded="rounded-none" zoom={!main} />
        <span aria-hidden className="absolute inset-0 bg-black/0 transition-colors duration-500 group-hover:bg-black/10" />
      </button>
    ) : null;
  const viewAll = (
    <button
      type="button"
      onClick={() => onOpen(0)}
      className="ez-fade-in absolute right-5 bottom-5 flex items-center gap-2 rounded-lg bg-white/95 px-4 py-2.5 text-[14px] text-title backdrop-blur hover:bg-white"
    >
      <Icon name="images" size={16} />
      {t("View all {n} photos", { n: photos.length })}
    </button>
  );
  return (
    <section id="gallery" aria-label={t("Photos")} className="w-full">
      {/* phones: one tall photo with a counter */}
      <div className="relative md:hidden">
        {tile(0, "h-[min(64vw,58svh)] min-h-[240px] w-full", "100vw", 0, true)}
        <button type="button" onClick={() => onOpen(0)} className="absolute right-3 bottom-3 flex items-center gap-1.5 rounded-md bg-inverse/80 px-2.5 py-1 text-[13px] text-white">
          <Icon name="images" size={14} /> 1 / {photos.length}
        </button>
      </div>
      <div className="relative hidden md:block">
        {photos.length >= 5 ? (
          <div className="grid h-[clamp(420px,calc(78svh-64px),760px)] grid-cols-4 grid-rows-2 gap-1.5">
            {tile(1, "", "25vw", 1)}
            {tile(0, "col-span-2 row-span-2", "50vw", 0, true)}
            {tile(2, "", "25vw", 2)}
            {tile(3, "", "25vw", 3)}
            {tile(4, "", "25vw", 4)}
          </div>
        ) : photos.length >= 3 ? (
          <div className="grid h-[clamp(420px,calc(78svh-64px),760px)] grid-cols-3 grid-rows-2 gap-1.5">
            {tile(0, "col-span-2 row-span-2", "66vw", 0, true)}
            {tile(1, "", "33vw", 1)}
            {tile(2, "", "33vw", 2)}
          </div>
        ) : (
          <div className="h-[clamp(400px,calc(78svh-64px),760px)]">{tile(0, "h-full w-full", "100vw", 0, true)}</div>
        )}
        {photos.length > 1 ? viewAll : null}
      </div>
    </section>
  );
}

function Reviews() {
  const t = useT();
  const { property } = useEngine();
  const reviews = (property.reviews ?? []).slice(0, 3);
  return (
    <section id="reviews" className="flex scroll-mt-24 flex-col gap-4">
      <SectionTitle icon="users">{t("What guests say")}</SectionTitle>
      <div className="grid gap-4 md:grid-cols-3">
        {reviews.map((r, i) => (
          <figure key={i} className={cn("flex flex-col gap-3 rounded-[14px] p-5", i % 2 === 0 ? "bg-inverse text-on-inverse" : "border border-line text-title")}>
            <span className="text-stars" aria-hidden>
              ★★★★★
            </span>
            <blockquote className="line-clamp-3">{r.text}</blockquote>
            <figcaption className={cn("text-[13px]", i % 2 === 0 ? "text-white/70" : "text-muted")}>
              {r.author}
              {r.date ? ` · ${r.date}` : ""}
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}

function FindUs() {
  const t = useT();
  const { property } = useEngine();
  const directions = property.location?.mapsUrl;
  return (
    <section id="map" className="grid scroll-mt-24 items-start gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <iframe
        title={t("Map of {name}", { name: property.name })}
        src={property.mapEmbedUrl}
        className="h-[280px] w-full rounded-[14px] border border-line sm:h-[320px]"
        loading="lazy"
        referrerPolicy="no-referrer-when-downgrade"
      />
      <div className="flex flex-col gap-3">
        <SectionTitle icon="map-pin">{t("Find us")}</SectionTitle>
        {property.address ? <p className="text-body">{property.address}</p> : null}
        {property.nearby?.length ? (
          <ul className="flex flex-col">
            {property.nearby.map((n) => (
              <li key={n.name} className="flex justify-between gap-4 border-b border-line-soft py-3">
                <span className="text-title">{n.name}</span>
                {n.time ? <span className="text-muted">{n.time}</span> : null}
              </li>
            ))}
          </ul>
        ) : null}
        {directions ? (
          <ButtonLink href={directions} external variant="outline" block iconRight="arrow-up-right">
            {t("Get directions")}
          </ButtonLink>
        ) : null}
      </div>
    </section>
  );
}

/** Check-in and check-out times, the house rules, and the start of the cancellation policy. */
function PropertyRules() {
  const t = useT();
  const f = useFmt();
  const { property, href } = useEngine();
  const cancellation = property.policyTexts?.cancellation?.trim();
  const hasFullPolicies = !!(property.policyTexts?.cancellation || property.policyTexts?.terms || property.policyTexts?.privacy);
  const time = (icon: IconName, label: string, value: string) => (
    <div className="flex items-center gap-3 rounded-xl bg-chip px-4 py-3.5">
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-card text-link">
        <Icon name={icon} size={18} />
      </span>
      <span className="flex flex-col">
        <span className="text-[13px] text-muted">{label}</span>
        <span className="text-[16px] font-medium text-title">{value}</span>
      </span>
    </div>
  );
  return (
    <section className="flex flex-col gap-6 rounded-[14px] border border-line-soft p-5 sm:p-6">
      <SectionTitle icon="shield-check">{t("Property rules")}</SectionTitle>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
        <div className="flex flex-col gap-5">
          <div className="grid grid-cols-2 gap-3">
            {time("log-in", t("Check-in"), t("from {time}", { time: f.time(property.policies.checkInTime) }))}
            {time("log-out", t("Check-out"), t("by {time}", { time: f.time(property.policies.checkOutTime) }))}
          </div>
          {property.policies.lines.length ? (
            <div className="flex flex-col gap-2.5">
              <h3 className="text-[15px] font-medium text-title">{t("House rules")}</h3>
              <ul className="flex flex-col gap-2">
                {property.policies.lines.map((l) => (
                  <li key={l} className="flex items-start gap-2.5 text-body">
                    <Icon name="check-circle" size={16} className="mt-0.5 shrink-0 text-success-text" />
                    {l}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
        {cancellation ? (
          <div className="flex flex-col gap-2.5 self-start rounded-xl border border-line-soft bg-overview p-4 sm:p-5">
            <h3 className="flex items-center gap-2 text-[15px] font-medium text-title">
              <Icon name="ban" size={16} className="text-muted" />
              {t("Cancellation policy")}
            </h3>
            <p className="line-clamp-5 whitespace-pre-line text-[14px] leading-relaxed text-body">{cancellation}</p>
          </div>
        ) : null}
      </div>
      {hasFullPolicies ? (
        <a href={href("/policies", { tab: "cancellation" })} className="flex items-center gap-1.5 self-start text-link hover:opacity-75 transition-opacity">
          {t("Read full policies, cancellation & extra-person charges")}
          <Icon name="arrow-right" size={15} />
        </a>
      ) : null}
    </section>
  );
}

/** The hotel's public promo codes: copy one now, apply it at checkout. */
function Offers({ offers }: { offers: { code: string; text: string }[] }) {
  const t = useT();
  const [copied, setCopied] = useState<string | null>(null);
  const copy = (code: string) => {
    void navigator.clipboard?.writeText(code).then(
      () => setCopied(code),
      () => setCopied(null),
    );
  };
  return (
    <section aria-label={t("Offers")} className="flex flex-col gap-2">
      {offers.slice(0, 3).map((o) => (
        <div key={o.code} className="flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-success/50 bg-success-soft/60 px-4 py-3">
          <Icon name="tag" size={18} className="shrink-0 text-success" />
          <p className="min-w-0 flex-1 text-title">
            {o.text}
            <span className="block text-[13px] text-body">{t("Use code {code} at checkout", { code: o.code })}</span>
          </p>
          <button
            type="button"
            onClick={() => copy(o.code)}
            className="flex items-center gap-1.5 rounded-lg border border-success/40 bg-card px-3 py-1.5 font-mono text-[14px] font-medium tracking-wide text-title hover:border-success"
            aria-label={t("Copy code {code}", { code: o.code })}
          >
            {o.code}
            <Icon name={copied === o.code ? "check" : "ticket"} size={14} className="text-success" />
          </button>
        </div>
      ))}
    </section>
  );
}

function SectionTitle({ icon, children }: { icon: IconName; children: React.ReactNode }) {
  return (
    <h2 className="flex items-center gap-2.5 text-[22px] font-medium text-title">
      <span className="grid size-9 place-items-center rounded-full bg-primary-soft text-link">
        <Icon name={icon} size={18} />
      </span>
      {children}
    </h2>
  );
}
