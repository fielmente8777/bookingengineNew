"use client";

/**
 * Design 11 · Auth: the hotel's photo on the left, Login / Register tabs on the right, then a
 * 6-digit code. Guests log in with the mobile number they booked with; the code comes by email.
 */
import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEngine } from "@/hooks/useEngine";
import { useAppDispatch } from "@/store/hooks";
import { signedIn } from "@/store/slices/auth";
import { guestUpdated } from "@/store/slices/cart";
import { useRegisterMutation, useSendOtpMutation, useVerifyOtpMutation, type OtpSent } from "@/services/api/engineApi";
import { apiErrorMessage } from "@/services/api/errors";
import { useT } from "@/i18n/I18nProvider";
import { isValidEmail, isValidPhone } from "@/lib/validation";
import { PhoneField } from "@/components/ui/PhoneField";
import { cn } from "@/lib/cn";
import { Brand } from "@/components/layout/Shell";
import { LanguageMenu } from "@/components/layout/LanguageMenu";
import { Photo } from "@/components/engine/Photo";
import { FormError, OtpStep } from "@/components/account/OtpStep";
import { Button } from "@/components/ui/Button";
import { Checkbox, TextField } from "@/components/ui/Form";
import { Icon } from "@/components/ui/Icon";

/** Only the engine's own pages may be the place to go after login. */
export function safeNext(next: string | null): string {
  return next && /^\/(book\/[a-z]+|bookings(\/[a-z]+)?)\/?$/.test(next) ? next : "/bookings";
}

export function AuthScreen({ mode }: { mode: "login" | "register" }) {
  const t = useT();
  const { property, href } = useEngine();
  const params = useSearchParams();
  const nextParam = params.get("next") ?? undefined;
  const photo = property.photos[0];
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1fr)]">
      <div className="relative hidden overflow-hidden bg-inverse lg:block">
        {photo ? <Photo photo={photo} alt="" className="absolute inset-0 h-full w-full opacity-60" sizes="50vw" rounded="rounded-none" priority /> : null}
        <div className="relative flex h-full flex-col justify-between p-12 text-white">
          <Brand name={property.name} logoUrl={property.logoUrl} href={href("/")} invert />
          <div className="flex flex-col gap-4">
            <p className="text-[36px] leading-tight font-medium">{t("Your stays, in one place.")}</p>
            <ul className="flex flex-col gap-2 text-[15px]">
              {[t("Details saved — check out faster"), t("See, print or cancel your bookings yourself"), t("No password: a code to your email")].map((line) => (
                <li key={line} className="flex items-center gap-2">
                  <Icon name="check" size={15} />
                  {line}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
      <div className="flex flex-col px-5 py-6 sm:px-10">
        <div className="flex items-center justify-between">
          <span className="lg:hidden">
            <Brand name={property.name} logoUrl={property.logoUrl} href={href("/")} />
          </span>
          <Link href={href("/")} className="hidden items-center gap-1.5 text-sm text-link hover:opacity-75 transition-opacity lg:inline-flex">
            <Icon name="arrow-left" size={14} /> {t("Back to {name}", { name: property.name })}
          </Link>
          <LanguageMenu />
        </div>
        <div className="mx-auto flex w-full max-w-[420px] flex-1 flex-col justify-center gap-6 py-10">
          <div className="grid grid-cols-2 rounded-xl bg-chip p-1" role="tablist">
            {(["login", "register"] as const).map((m) => (
              <Link
                key={m}
                role="tab"
                aria-selected={mode === m}
                href={href(`/${m}`, { next: nextParam })}
                className={cn("rounded-lg py-2.5 text-center text-[14px]", mode === m ? "bg-card text-title" : "text-body hover:text-title")}
              >
                {m === "login" ? t("Login") : t("Register")}
              </Link>
            ))}
          </div>
          {mode === "login" ? <LoginForm /> : <RegisterForm />}
        </div>
      </div>
    </div>
  );
}

function useAfterLogin() {
  const { href } = useEngine();
  const router = useRouter();
  const next = safeNext(useSearchParams().get("next"));
  return () => router.push(href(next));
}

/** Flag + code (the visitor's country to start with) and the number. */
function PhoneInput({ value, onChange, error, label }: { value: string; onChange: (v: string) => void; error?: string | null; label: string }) {
  const t = useT();
  return <PhoneField label={label} numberLabel={label} codeLabel={t("Country code")} required value={value} onChange={onChange} error={error} />;
}

function LoginForm() {
  const t = useT();
  const dispatch = useAppDispatch();
  const done = useAfterLogin();
  const [phone, setPhone] = useState("");
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [sent, setSent] = useState<(OtpSent & { at: number }) | null>(null);
  const [sendOtp, sending] = useSendOtpMutation();
  const [verifyOtp, verifying] = useVerifyOtpMutation();
  const [error, setError] = useState<string | null>(null);

  async function send() {
    setError(null);
    if (!isValidPhone(phone)) {
      setPhoneError(t("Enter a valid mobile number."));
      return;
    }
    try {
      setSent({ ...(await sendOtp({ phone }).unwrap()), at: Date.now() });
    } catch (err) {
      setError(apiErrorMessage(err as never));
    }
  }

  async function verify(code: string) {
    setError(null);
    try {
      const session = await verifyOtp({ phone, code }).unwrap();
      dispatch(signedIn(session));
      dispatch(guestUpdated({ phone: session.phone, ...(session.name ? { fullName: session.name } : {}), ...(session.email ? { email: session.email } : {}) }));
      done();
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
        resending={sending.isLoading}
        onChangeNumber={() => setSent(null)}
        verifying={verifying.isLoading}
        error={error}
        submitLabel={t("Verify & view bookings")}
      />
    );
  }
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      <div>
        <h1 className="text-[26px] font-medium text-title">{t("Welcome back")}</h1>
        <p className="text-muted">{t("Log in with the mobile number you booked with — we'll email you a code.")}</p>
      </div>
      <PhoneInput
        label={t("Mobile number")}
        value={phone}
        onChange={(v) => {
          setPhone(v);
          setPhoneError(null);
        }}
        error={phoneError}
      />
      <FormError message={error} />
      <Button type="submit" size="lg" block loading={sending.isLoading}>
        {t("Send code")}
      </Button>
      <p className="text-center text-[13px] text-muted">{t("Use the number on your booking. No password needed.")}</p>
    </form>
  );
}

function RegisterForm() {
  const t = useT();
  const { property } = useEngine();
  const dispatch = useAppDispatch();
  const done = useAfterLogin();
  const [form, setForm] = useState({ fullName: "", email: "", phone: "", terms: false, marketing: false });
  const [errors, setErrors] = useState<Partial<Record<"fullName" | "email" | "phone" | "terms", string>>>({});
  const [sent, setSent] = useState<(OtpSent & { at: number }) | null>(null);
  const [register, registering] = useRegisterMutation();
  const [verifyOtp, verifying] = useVerifyOtpMutation();
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<typeof form>) => setForm({ ...form, ...patch });

  async function submit() {
    const found: typeof errors = {};
    if (form.fullName.trim().length < 2) found.fullName = t("Enter your full name.");
    if (!isValidEmail(form.email)) found.email = t("Enter an email address like name@example.com.");
    if (!isValidPhone(form.phone)) found.phone = t("Enter a valid mobile number.");
    if (!form.terms) found.terms = t("Please accept the terms to register.");
    setErrors(found);
    if (Object.keys(found).length) return;
    setError(null);
    try {
      const res = await register({ fullName: form.fullName.trim(), email: form.email.trim(), phone: form.phone, marketing: form.marketing }).unwrap();
      setSent({ ...res, at: Date.now() });
    } catch (err) {
      setError(apiErrorMessage(err as never));
    }
  }

  async function verify(code: string) {
    setError(null);
    try {
      const session = await verifyOtp({ phone: form.phone, code }).unwrap();
      dispatch(signedIn({ ...session, name: session.name ?? form.fullName, email: session.email ?? form.email }));
      dispatch(guestUpdated({ fullName: form.fullName.trim(), email: form.email.trim(), phone: form.phone }));
      done();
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
        onResend={submit}
        resending={registering.isLoading}
        onChangeNumber={() => setSent(null)}
        verifying={verifying.isLoading}
        error={error}
        submitLabel={t("Verify & create account")}
      />
    );
  }
  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div>
        <h1 className="text-[26px] font-medium text-title">{t("Create your account")}</h1>
        <p className="text-muted">{t("Manage your bookings and check out faster next time.")}</p>
      </div>
      <TextField label={t("Full name")} required autoComplete="name" value={form.fullName} onChange={(e) => set({ fullName: e.target.value })} error={errors.fullName} />
      <TextField label={t("Email address")} required type="email" autoComplete="email" value={form.email} onChange={(e) => set({ email: e.target.value })} error={errors.email} />
      <PhoneInput label={t("Mobile number")} value={form.phone} onChange={(v) => set({ phone: v })} error={errors.phone} />
      <Checkbox checked={form.terms} onChange={(v) => set({ terms: v })} error={errors.terms}>
        {t("I accept the terms and privacy policy.")}
      </Checkbox>
      <Checkbox checked={form.marketing} onChange={(v) => set({ marketing: v })}>
        {t("Send me {name} offers by email", { name: property.name })} <span className="text-hint">({t("optional")})</span>
      </Checkbox>
      <FormError message={error} />
      <Button type="submit" size="lg" block loading={registering.isLoading}>
        {t("Register & get code")}
      </Button>
    </form>
  );
}
