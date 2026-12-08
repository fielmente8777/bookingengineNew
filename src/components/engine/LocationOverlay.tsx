"use client";

/** Design 02 · Change location (07 on phones as a sheet): the group's properties, by city. */
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useEngine } from "@/hooks/useEngine";
import { useStay } from "@/hooks/useStay";
import { useGetLocationsQuery } from "@/services/api/engineApi";
import { useAppDispatch } from "@/store/hooks";
import { selectionsCleared } from "@/store/slices/cart";
import { propertyOpened } from "@/store/slices/engine";
import { useT } from "@/i18n/I18nProvider";
import { useFmt } from "@/i18n/format";
import { engineHref } from "@/lib/engine-link";
import { cn } from "@/lib/cn";
import { Overlay, Skeleton, Notice } from "../ui/Surface";
import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";
import { Photo } from "./Photo";

export function LocationOverlay({ onClose }: { onClose: () => void }) {
  const t = useT();
  const f = useFmt();
  const { ids, property } = useEngine();
  const stay = useStay();
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { data, isLoading, error } = useGetLocationsQuery({ ndid: ids.ndid });
  const [query, setQuery] = useState("");
  const [city, setCity] = useState<string | null>(null);
  const [chosen, setChosen] = useState(ids.hid);

  const cities = useMemo(() => [...new Set((data ?? []).map((l) => l.city).filter(Boolean))], [data]);
  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data ?? []).filter((l) => (!city || l.city === city) && (!q || `${l.name} ${l.city} ${l.region}`.toLowerCase().includes(q)));
  }, [data, query, city]);
  const target = data?.find((l) => l.hid === chosen);

  function go() {
    if (chosen === ids.hid) return onClose();
    // room picks belong to one property; dates and guests carry over
    dispatch(selectionsCleared());
    dispatch(propertyOpened({ ndid: ids.ndid, hid: chosen }));
    router.push(engineHref("/", { ndid: ids.ndid, hid: chosen }));
    onClose();
  }

  const footer = (
    <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
      <Button variant="outline" onClick={onClose}>
        {t("Keep {name}", { name: property.name })}
      </Button>
      <Button onClick={go} disabled={!target || chosen === ids.hid}>
        {t("Switch to {name}", { name: target?.name ?? "" })}
      </Button>
    </div>
  );

  return (
    <Overlay open onClose={onClose} title={t("Change location")} width="wide" footer={footer}>
      <div className="flex flex-col gap-4">
        {stay.checkIn && stay.checkOut ? (
          <p className="-mt-2 text-muted">
            {t("Showing {range} · {guests}", { range: f.range(stay.checkIn, stay.checkOut), guests: f.guests(stay.rooms) })}
          </p>
        ) : null}
        <label className="flex min-h-11 items-center gap-3 rounded-lg border border-line bg-field px-3.5 focus-within:border-primary">
          <Icon name="search" className="text-hint" />
          <span className="sr-only">{t("Search a city or property")}</span>
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("Search a city or property")} className="w-full bg-transparent text-[14px] text-title outline-none placeholder:text-hint" />
        </label>
        {cities.length > 1 ? (
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setCity(null)} className={cn("rounded-full border px-4 py-2 text-[14px]", city === null ? "border-inverse bg-inverse text-on-inverse" : "border-line")}>
              {t("All")} ({data?.length ?? 0})
            </button>
            {cities.map((c) => (
              <button key={c} type="button" onClick={() => setCity(c)} className={cn("rounded-full border px-4 py-2 text-[14px]", city === c ? "border-inverse bg-inverse text-on-inverse" : "border-line")}>
                {c} ({data?.filter((l) => l.city === c).length})
              </button>
            ))}
          </div>
        ) : null}
        {isLoading ? (
          <div className="flex flex-col gap-3">
            <Skeleton className="h-24 rounded-xl" />
            <Skeleton className="h-24 rounded-xl" />
          </div>
        ) : error ? (
          <Notice tone="danger">{t("We couldn't load the other locations. Try again in a moment.")}</Notice>
        ) : (
          <ul className="flex flex-col gap-3" role="radiogroup" aria-label={t("Properties")}>
            {list.map((l) => {
              const active = l.hid === chosen;
              return (
                <li key={l.hid}>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setChosen(l.hid)}
                    className={cn("flex w-full items-center gap-4 rounded-xl border p-3 text-left transition-colors", active ? "border-primary bg-primary-soft ring-1 ring-primary" : "border-line bg-card hover:border-title")}
                  >
                    <Photo photo={l.photo} alt="" className="h-[84px] w-28 shrink-0" sizes="112px" rounded="rounded-lg" />
                    <span className="flex min-w-0 flex-1 flex-col gap-1">
                      <span className="flex flex-wrap items-center gap-2 text-[17px] text-title">
                        {l.name}
                        {l.hid === ids.hid ? <span className="rounded bg-inverse px-1.5 py-0.5 text-[11px] text-on-inverse">{t("You are here")}</span> : null}
                      </span>
                      <span className="text-[14px] text-body">{[l.city, l.region].filter(Boolean).join(" · ")}</span>
                      {l.category ? <span className="text-[13px] text-muted">{l.category}</span> : null}
                    </span>
                  </button>
                </li>
              );
            })}
            {list.length === 0 ? <p className="text-body">{t("No property matches “{q}”.", { q: query })}</p> : null}
          </ul>
        )}
        <Notice tone="warning" icon="info">
          {t("Your dates and guests come with you. You'll pick a room again at the new property.")}
        </Notice>
      </div>
    </Overlay>
  );
}
