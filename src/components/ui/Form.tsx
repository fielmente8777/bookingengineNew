/**
 * Form controls: labelled fields, a select, a checkbox, a radio card and the quantity
 * stepper, with the design's states (default, focus, disabled, error).
 */
"use client";

import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/cn";
import { Icon } from "./Icon";

const fieldBase =
  "w-full min-h-11 rounded-lg border bg-field px-3.5 text-[14px] text-title placeholder:text-hint outline-none transition-colors focus:border-primary disabled:bg-chip disabled:text-hint";

interface FieldShellProps {
  label: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  required?: boolean;
  optional?: boolean;
  children: (ids: { id: string; describedBy?: string; invalid: boolean }) => ReactNode;
  className?: string;
}

export function FieldShell({ label, hint, error, required, optional, children, className }: FieldShellProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(" ") || undefined;
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={id} className="text-[13px] text-body">
        {label}
        {required ? <span aria-hidden> *</span> : null}
        {optional ? <span className="text-hint"> (optional)</span> : null}
      </label>
      {children({ id, describedBy, invalid: !!error })}
      {error ? (
        <p id={errorId} className="flex items-center gap-1.5 text-[13px] text-danger-text">
          <Icon name="info" size={14} />
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className="text-[13px] text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

type TextFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, "id"> & {
  label: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  optional?: boolean;
};

export function TextField({ label, hint, error, optional, required, className, ...input }: TextFieldProps) {
  return (
    <FieldShell label={label} hint={hint} error={error} required={required} optional={optional} className={className}>
      {({ id, describedBy, invalid }) => (
        <input
          id={id}
          required={required}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          className={cn(fieldBase, invalid ? "border-danger-text text-danger-text" : "border-line")}
          {...input}
        />
      )}
    </FieldShell>
  );
}

type TextAreaProps = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "id"> & {
  label: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  optional?: boolean;
};

export function TextArea({ label, hint, error, optional, required, className, ...input }: TextAreaProps) {
  return (
    <FieldShell label={label} hint={hint} error={error} required={required} optional={optional} className={className}>
      {({ id, describedBy, invalid }) => (
        <textarea
          id={id}
          required={required}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          rows={3}
          className={cn(fieldBase, "py-3", invalid ? "border-danger-text" : "border-line")}
          {...input}
        />
      )}
    </FieldShell>
  );
}

type SelectFieldProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, "id"> & {
  label: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  optional?: boolean;
  options: { value: string; label: string }[];
  placeholder?: string;
};

export function SelectField({ label, hint, error, optional, required, options, placeholder, className, ...select }: SelectFieldProps) {
  return (
    <FieldShell label={label} hint={hint} error={error} required={required} optional={optional} className={className}>
      {({ id, describedBy, invalid }) => (
        <div className="relative">
          <select
            id={id}
            required={required}
            aria-invalid={invalid || undefined}
            aria-describedby={describedBy}
            className={cn(fieldBase, "appearance-none pr-10", invalid ? "border-danger-text" : "border-line")}
            {...select}
          >
            {placeholder ? (
              <option value="" disabled>
                {placeholder}
              </option>
            ) : null}
            {options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          <Icon name="chevron-down" className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-hint" />
        </div>
      )}
    </FieldShell>
  );
}

export function Checkbox({
  checked,
  onChange,
  children,
  error,
  name,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  children: ReactNode;
  error?: string | null;
  name?: string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="flex cursor-pointer items-start gap-3 text-sm text-body">
        <input
          type="checkbox"
          name={name}
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          aria-invalid={!!error || undefined}
          className="peer sr-only"
        />
        <span
          aria-hidden
          className={cn(
            "mt-0.5 grid size-5 place-items-center rounded border transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-primary",
            checked ? "border-primary bg-primary text-on-primary" : error ? "border-danger-text bg-field" : "border-line bg-field",
          )}
        >
          {checked ? <Icon name="check" size={14} strokeWidth={2.5} /> : null}
        </span>
        <span>{children}</span>
      </label>
      {error ? <p className="pl-8 text-[13px] text-danger-text">{error}</p> : null}
    </div>
  );
}

/** A selectable row with a radio button and an amount on the right, used for payment options. */
export function RadioCard({
  name,
  value,
  checked,
  onSelect,
  title,
  detail,
  aside,
  disabled,
}: {
  name: string;
  value: string;
  checked: boolean;
  onSelect: (v: string) => void;
  title: ReactNode;
  detail?: ReactNode;
  aside?: ReactNode;
  disabled?: boolean;
}) {
  return (
    <label
      className={cn(
        "flex items-center gap-4 rounded-[10px] border px-4 py-3.5 transition-colors",
        disabled ? "cursor-not-allowed border-line-soft text-hint" : "cursor-pointer",
        !disabled && (checked ? "border-primary bg-primary-soft ring-1 ring-primary" : "border-line bg-card hover:border-title"),
      )}
    >
      <input type="radio" name={name} value={value} checked={checked} disabled={disabled} onChange={() => onSelect(value)} className="peer sr-only" />
      <span
        aria-hidden
        className={cn(
          "grid size-5 shrink-0 place-items-center rounded-full border-2 peer-focus-visible:outline-2 peer-focus-visible:outline-primary",
          checked ? "border-primary" : "border-line",
        )}
      >
        {checked ? <span className="size-2.5 rounded-full bg-primary" /> : null}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className={cn("text-[15px]", disabled ? "text-hint" : "text-title")}>{title}</span>
        {detail ? <span className="text-[13px] text-muted">{detail}</span> : null}
      </span>
      {aside ? <span className={cn("text-[16px] font-medium tabular-nums", disabled ? "text-hint" : "text-title")}>{aside}</span> : null}
    </label>
  );
}

/** "−  0  +" from the design. Announces its value to screen readers. */
export function Stepper({
  value,
  onChange,
  min = 0,
  max = 99,
  label,
  size = "md",
}: {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  label: string;
  size?: "md" | "sm";
}) {
  const btn = cn(
    "grid place-items-center rounded-lg border border-line bg-card text-title transition-colors hover:border-title disabled:border-line-soft disabled:text-hint disabled:hover:border-line-soft",
    size === "md" ? "size-9" : "size-8",
  );
  return (
    <div role="group" aria-label={label} className="inline-flex items-center gap-3">
      <button type="button" className={btn} onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min} aria-label={`Fewer: ${label}`}>
        <Icon name="minus" size={16} />
      </button>
      <output aria-live="polite" className="min-w-5 text-center text-[15px] text-title tabular-nums">
        {value}
      </output>
      <button type="button" className={btn} onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max} aria-label={`More: ${label}`}>
        <Icon name="plus" size={16} />
      </button>
    </div>
  );
}
