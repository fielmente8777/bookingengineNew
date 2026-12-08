"use client";

/** Design 13 · Policies: the hotel's own privacy, terms and cancellation texts, and its rules. Tabs without text are hidden. */
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEngine } from "@/hooks/useEngine";
import { useT } from "@/i18n/I18nProvider";
import { useFmt } from "@/i18n/format";
import { cn } from "@/lib/cn";
import { WHATSAPP_URL } from "@/config";
import { EngineShell } from "@/components/layout/Shell";

type Tab = "privacy" | "terms" | "cancellation" | "rules";

export function PoliciesScreen() {
  const t = useT();
  const f = useFmt();
  const { property, href } = useEngine();
  const texts = property.policyTexts ?? {};
  const tabs: { id: Tab; label: string }[] = [
    ...(texts.privacy ? [{ id: "privacy" as const, label: t("Privacy policy") }] : []),
    ...(texts.terms ? [{ id: "terms" as const, label: t("Terms & conditions") }] : []),
    ...(texts.cancellation ? [{ id: "cancellation" as const, label: t("Cancellation & refund") }] : []),
    { id: "rules", label: t("Property rules") },
  ];
  const asked = useSearchParams().get("tab") as Tab | null;
  const tab = tabs.find((x) => x.id === asked)?.id ?? tabs[0].id;
  const wa = property.contact.whatsapp?.replace(/\D/g, "");
  const text = tab === "rules" ? null : texts[tab];

  return (
    <EngineShell>
      <div className="grid items-start gap-8 lg:grid-cols-[220px_minmax(0,1fr)]">
        <nav aria-label={t("Policies")} className="flex flex-col gap-1">
          <p className="mb-2 px-3 text-[12px] tracking-[0.08em] text-muted uppercase">{t("Policies")}</p>
          {tabs.map((x) => (
            <Link
              key={x.id}
              href={href("/policies", { tab: x.id })}
              aria-current={tab === x.id ? "page" : undefined}
              className={cn("rounded-lg px-3 py-2.5", tab === x.id ? "bg-inverse text-on-inverse" : "text-title hover:bg-chip")}
            >
              {x.label}
            </Link>
          ))}
          {wa ? (
            <p className="mt-4 px-3 text-[13px] text-muted">
              {t("Questions?")}{" "}
              <a href={`${WHATSAPP_URL}/${wa}`} target="_blank" rel="noopener noreferrer" className="text-link hover:opacity-75 transition-opacity">
                {t("Chat on WhatsApp")}
              </a>
            </p>
          ) : null}
        </nav>
        <article className="flex max-w-[820px] flex-col gap-4">
          <h1 className="text-[30px] font-medium text-title sm:text-[36px]">{tabs.find((x) => x.id === tab)?.label}</h1>
          <p className="text-muted">{t("Applies to {name}", { name: property.name })}</p>
          {text ? (
            text
              .split(/\n{2,}|(?<=\.)\s(?=\d+\.\s)/)
              .map((p) => p.trim())
              .filter(Boolean)
              .map((p, i) => (
                <p key={i} className="leading-relaxed whitespace-pre-line text-title">
                  {p}
                </p>
              ))
          ) : (
            <>
              <div className="flex flex-wrap gap-2">
                <span className="rounded-md bg-chip px-3 py-2">{t("Check-in {time}", { time: f.time(property.policies.checkInTime) })}</span>
                <span className="rounded-md bg-chip px-3 py-2">{t("Check-out {time}", { time: f.time(property.policies.checkOutTime) })}</span>
              </div>
              <ul className="flex list-disc flex-col gap-2 pl-5 text-title">
                {property.policies.lines.map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
            </>
          )}
        </article>
      </div>
    </EngineShell>
  );
}
