"use client";

import { useT } from "@/i18n/I18nProvider";
/**
 * Every screen sits inside EngineGate. It reads ?id=&hid= (the old engine's link format),
 * loads the property once, applies a stay passed in the link, picks default dates,
 * and shows the "Property loading" / "Property not found" screens (31, 32).
 */
import { Suspense, useEffect, useMemo, useRef, type ReactNode } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useAppDispatch, useAppSelector, useAppStore } from "@/store/hooks";
import { isOtherProperty, propertyOpened } from "@/store/slices/engine";
import { datesChosen, newVisit, searchReset, stayFromLink } from "@/store/slices/search";
import { parseEngineParams } from "@/lib/engine-link";
import { addDays, todayIn } from "@/lib/dates";
import { useGetPropertyQuery } from "@/services/api/engineApi";
import { apiErrorCode, apiErrorStatus } from "@/services/api/errors";
import { EngineContext } from "@/hooks/useEngine";
import { PropertyThemeStyle } from "./PropertyTheme";
import { PlainShell } from "../layout/Shell";
import { StateScreen } from "./StateScreen";
import { HomeScreen } from "@/screens/HomeScreen";
import { Skeleton, Spinner } from "../ui/Surface";

/**
 * True once per page load when the booking link itself was opened (typed, pasted, clicked
 * on the hotel's site), not refreshed or reached with Back. Only then is the saved stay
 * from an earlier visit in this tab dropped. Payment returns land on /book/..., not here.
 */
let visitChecked = false;
function isFreshOpenOfLink(pathname: string): boolean {
  if (visitChecked) return false;
  visitChecked = true;
  if (pathname !== "/" && pathname !== "") return false;
  const nav = performance.getEntriesByType?.("navigation")[0] as PerformanceNavigationTiming | undefined;
  return nav?.type === "navigate";
}

export function EngineGate({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<LoadingProperty />}>
      <GateInner>{children}</GateInner>
    </Suspense>
  );
}

function GateInner({ children }: { children: ReactNode }) {
  const t = useT();
  const params = useSearchParams();
  const pathname = usePathname();
  const link = useMemo(() => parseEngineParams(params), [params]);
  const dispatch = useAppDispatch();
  const store = useAppStore();
  const applied = useRef<string | null>(null);

  // Remember the property; another property means a fresh search. A stay in the link
  // is applied once for each link opened.
  useEffect(() => {
    const key = params.toString();
    if (!link || applied.current === key) return;
    applied.current = key;
    const ids = { ndid: link.ndid, hid: link.hid };
    if (isOtherProperty(store.getState().engine.ids, ids)) dispatch(searchReset());
    else if (isFreshOpenOfLink(pathname)) dispatch(newVisit());
    dispatch(propertyOpened(ids));
    if (link.checkIn || link.adults || link.rooms || link.children) dispatch(stayFromLink(link));
  }, [link, params, pathname, dispatch, store]);

  const property = useGetPropertyQuery(link ? { ndid: link.ndid, hid: link.hid } : { ndid: "", hid: "" }, { skip: !link });
  const checkIn = useAppSelector((s) => s.search.checkIn);
  const checkOut = useAppSelector((s) => s.search.checkOut);
  const today = property.data ? todayIn(property.data.timezone) : null;

  // Default stay (tonight, one night) when there are no dates, or saved dates have passed.
  useEffect(() => {
    if (!today) return;
    if (!checkIn || !checkOut || checkIn < today) dispatch(datesChosen({ checkIn: today, checkOut: addDays(today, 1) }));
  }, [today, checkIn, checkOut, dispatch]);

  const value = useMemo(() => (link && property.data ? { ids: { ndid: link.ndid, hid: link.hid }, property: property.data } : null), [link, property.data]);

  if (!link) {
    // engine.eazotel.com with no hotel: the Eazotel home page (hotel search, bookings, list your property)
    if (pathname === "/" || pathname === "") return <HomeScreen />;
    return (
      <PlainShell>
        <StateScreen
          icon="search"
          chip={t("Booking link incomplete")}
          title={t("We need to know which hotel.")}
          body={t("This booking link is missing the hotel's details. Open the booking link from the hotel's website, or find the hotel on Eazotel.")}
          actions={[{ label: t("Find a hotel"), icon: "search", href: "/" }]}
        />
      </PlainShell>
    );
  }
  if (property.isLoading || (!property.data && property.isFetching)) return <LoadingProperty />;
  if (property.error || !value) {
    // Only the API's own answer means "no such hotel". Any other 404 (for example
    // ROUTE_NOT_FOUND while gian-new's booking routes aren't deployed) is our problem, not the link's.
    const code = apiErrorCode(property.error);
    const notFound = code === "PROPERTY_NOT_FOUND";
    const offline = code === "NETWORK";
    return (
      <PlainShell>
        {notFound ? (
          <StateScreen
            icon="building"
            chip="404 · Property not found"
            title={t("This stay couldn't be found.")}
            body={t("The link may be out of date or the property may no longer be available. Check the link with the hotel, or open it again from the hotel's website.")}
          />
        ) : (
          <StateScreen
            icon={offline ? "wifi-off" : "alert"}
            chip={offline ? "Connection issue" : "Booking unavailable"}
            chipTone="danger"
            title={offline ? "We couldn't load the hotel." : "Online booking isn't available right now."}
            body={
              offline
                ? "Check your connection and try again. Nothing has been booked or charged."
                : "This is a problem on our side, not with your link. Please try again shortly, or contact the hotel directly. Nothing has been booked or charged."
            }
            actions={[{ label: t("Try again"), icon: "refresh", onClick: () => property.refetch(), loading: property.isFetching }]}
            footnote={code && !offline ? <span className="font-mono">Error: {code}{apiErrorStatus(property.error) ? ` · ${apiErrorStatus(property.error)}` : ""}</span> : undefined}
          />
        )}
      </PlainShell>
    );
  }

  return (
    <EngineContext.Provider value={value}>
      <PropertyThemeStyle property={value.property} />
      {children}
    </EngineContext.Provider>
  );
}

/** Design screen 31. */
function LoadingProperty() {
  const t = useT();
  return (
    <PlainShell>
      <div className="mx-auto flex w-full max-w-[760px] flex-col gap-6 pt-6 sm:pt-14">
        <div className="flex items-center gap-3">
          <Spinner label={t("Getting the hotel ready")} />
          <h1 className="text-2xl font-semibold text-title sm:text-[32px]">{t("Getting the hotel ready…")}</h1>
        </div>
        <p className="text-[15px] text-body">{t("Loading photographs, room details and hotel settings. Please wait. There is nothing you need to do.")}</p>
        <Skeleton className="h-[260px] w-full rounded-xl" />
        <div className="grid grid-cols-2 gap-4">
          <Skeleton className="h-24 rounded-xl" />
          <Skeleton className="h-24 rounded-xl" />
        </div>
      </div>
    </PlainShell>
  );
}
