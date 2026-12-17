"use client";

/** Design 03 · Add-ons ("Enhance your stay"). Hotels without add-ons never see this step. */
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import type { Extra } from "@/types/engine";
import { useEngine } from "@/hooks/useEngine";
import { useExtras } from "@/hooks/useStay";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { extraDetailSet, extraToggled } from "@/store/slices/cart";
import { useT } from "@/i18n/I18nProvider";
import { useMoney } from "@/i18n/useMoney";
import { isValidFlight } from "@/lib/validation";
import { CheckoutFrame } from "@/components/booking/Flow";
import { CheckoutSummary } from "@/components/booking/SummaryCards";
import { BackLink, PageTitle } from "@/components/layout/Shell";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/Form";
import { Skeleton } from "@/components/ui/Surface";

export function AddonsScreen() {
  return (
    <CheckoutFrame step="addons">
      <Addons />
    </CheckoutFrame>
  );
}

const UNIT: Record<Extra["pricing"], string> = { per_stay: "per stay", per_night: "per night", per_adult_per_night: "per guest / night" };

function Addons() {
  const { money } = useMoney();
  const t = useT();
  const { href } = useEngine();
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { data: extras, isLoading } = useExtras();
  const chosen = useAppSelector((s) => s.cart.extras);
  const details = useAppSelector((s) => s.cart.extraDetails);

  // no add-ons at this hotel: this step doesn't exist
  useEffect(() => {
    if (extras && extras.length === 0) router.replace(href("/book/checkout"));
  }, [extras, router, href]);

  const missing = (extras ?? []).find((e) => chosen.includes(e.id) && e.needs === "flight_number" && !isValidFlight(details[e.id] ?? ""));
  const next = () => router.push(href("/book/checkout"));

  return (
    <div className="flex flex-col items-start gap-8 lg:flex-row">
      <div className="flex w-full min-w-0 flex-1 flex-col gap-5">
        <BackLink href={`${href("/")}#rooms`}>{t("Back to rooms")}</BackLink>
        <PageTitle sub={t("Optional — add what you'd like now, or skip. You can also ask the hotel after booking.")}>{t("Enhance your stay")}</PageTitle>
        <h2 className="text-[16px] text-body">{t("For your stay")}</h2>
        {isLoading ? (
          <Skeleton className="h-40 rounded-[14px]" />
        ) : (
          <ul className="flex flex-col gap-2.5">
            {(extras ?? []).map((e) => {
              const on = chosen.includes(e.id);
              return (
                <li key={e.id} className="flex flex-col gap-3 rounded-xl border border-line-soft bg-card px-5 py-4">
                  <div className="flex items-center gap-4">
                    <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-lg bg-chip text-[13px] font-medium text-body">
                      {e.name
                        .split(/\s+/)
                        .slice(0, 2)
                        .map((w) => w[0])
                        .join("")
                        .toUpperCase()}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-2 text-[16px] text-title">
                        {e.name}
                        {e.price === 0 ? <span className="rounded bg-success-soft px-1.5 py-0.5 text-[11px] font-medium text-success">{t("OFFER")}</span> : null}
                      </p>
                      <p className="text-[13px] text-muted">{e.description}</p>
                    </div>
                    <div className="hidden text-right sm:block">
                      <p className="font-medium text-title tabular-nums">{e.price === 0 ? t("Free") : money(e.price)}</p>
                      <p className="text-[12px] text-muted">{t(UNIT[e.pricing])}</p>
                    </div>
                    <Button variant={on ? "primary" : "outline"} icon={on ? "check" : undefined} onClick={() => dispatch(extraToggled(e.id))} aria-label={on ? t("{name} added. Remove", { name: e.name }) : t("Add {name}", { name: e.name })}>
                      {on ? t("Added") : t("Add")}
                    </Button>
                  </div>
                  {on && e.needs === "flight_number" ? (
                    <TextField
                      label={t("Flight or train number")}
                      required
                      value={details[e.id] ?? ""}
                      onChange={(ev) => dispatch(extraDetailSet({ id: e.id, value: ev.target.value.toUpperCase() }))}
                      placeholder="6E 2205"
                      error={details[e.id] && !isValidFlight(details[e.id]) ? t("Enter a flight number like 6E 2205.") : null}
                    />
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <div className="w-full shrink-0 lg:sticky lg:top-6 lg:w-[384px]">
        <CheckoutSummary
          action={
            <Button size="lg" block onClick={next} disabled={!!missing}>
              {t("Continue to details")}
            </Button>
          }
          footer={
            <button type="button" onClick={next} className="text-center text-[14px] text-white/80 hover:text-white">
              {t("Skip add-ons")}
            </button>
          }
        />
      </div>
    </div>
  );
}
