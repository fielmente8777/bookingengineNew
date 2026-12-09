"use client";

/**
 * A mobile number with its country: a flag + code dropdown (searchable by country, code or
 * ISO letters) and the number. The country starts as the visitor's (time zone, then browser
 * language, then India) unless the saved number already has a code. The value given back is
 * one string, "+44 7700 900123", the shape the API and the validation already use.
 */
import { useId, useMemo, useState } from "react";
import { COUNTRIES, flagUrl, splitPhone, visitorCountry, type Country } from "@/lib/countries";
import { cn } from "@/lib/cn";
import { Select, type SelectOption } from "./Select";

export function Flag({ iso, size = 18 }: { iso: string; size?: number }) {
  return (
    // a plain <img>: an 18px flag gains nothing from the image optimiser
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={flagUrl(iso)}
      alt=""
      width={size}
      height={Math.round(size * 0.75)}
      loading="lazy"
      className="shrink-0 rounded-[2px] object-cover shadow-[0_0_0_1px_rgba(0,0,0,0.08)]"
      style={{ width: size, height: Math.round(size * 0.75) }}
    />
  );
}

/** Dropdown rows for the countries: flag, name, and (for phones) the code. */
export function countryOptions(withDial: boolean): SelectOption[] {
  return COUNTRIES.map((c) => ({
    value: c.iso,
    label: c.name,
    icon: <Flag iso={c.iso} />,
    ...(withDial
      ? {
          hint: c.dial,
          short: (
            <>
              <Flag iso={c.iso} />
              <span className="tabular-nums">{c.dial}</span>
            </>
          ),
        }
      : {}),
    keywords: `${c.dial} ${c.iso}`,
  }));
}

export function PhoneField({
  label,
  value,
  onChange,
  error,
  required,
  codeLabel = "Country code",
  numberLabel,
  autoComplete = "tel-national",
}: {
  label: string;
  value: string;
  onChange: (phone: string) => void;
  error?: string | null;
  required?: boolean;
  codeLabel?: string;
  /** the number box's own name for screen readers (default: the label) */
  numberLabel?: string;
  autoComplete?: string;
}) {
  const id = useId();
  const options = useMemo(() => countryOptions(true), []);
  // the visitor's country, worked out once; a saved number's own code wins
  const [chosen, setChosen] = useState<Country>(() => splitPhone(value, visitorCountry()).country);
  const { country, number } = splitPhone(value, chosen);
  const join = (c: Country, n: string) => (n.trim() ? `${c.dial} ${n.trim()}` : "");

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[13px] text-body">
        {label} {required ? <span aria-hidden>*</span> : null}
      </label>
      <div className="flex gap-2">
        <Select
          ariaLabel={codeLabel}
          value={country.iso}
          options={options}
          width="w-[104px] shrink-0"
          menuMinWidth={280}
          onChange={(e) => {
            const next = COUNTRIES.find((c) => c.iso === e.target.value) ?? country;
            setChosen(next);
            onChange(join(next, number));
          }}
        />
        <input
          id={id}
          aria-label={numberLabel}
          type="tel"
          inputMode="tel"
          autoComplete={autoComplete}
          value={number}
          onChange={(e) => {
            const typed = e.target.value;
            // a full international number pasted in: take its code from it
            if (typed.trim().startsWith("+")) {
              const split = splitPhone(typed, country);
              setChosen(split.country);
              onChange(join(split.country, split.number));
              return;
            }
            onChange(join(country, typed));
          }}
          aria-invalid={!!error || undefined}
          placeholder={country.iso === "in" ? "98XXX XXXXX" : "Mobile number"}
          className={cn(
            "min-h-11 min-w-0 flex-1 rounded-lg border bg-field px-3.5 text-[14px] text-title outline-none placeholder:text-hint focus:border-primary",
            error ? "border-danger-text" : "border-line",
          )}
        />
      </div>
      {error ? <p className="text-[13px] text-danger-text">{error}</p> : null}
    </div>
  );
}
