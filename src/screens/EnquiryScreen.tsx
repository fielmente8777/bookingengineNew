"use client";

import { useT } from "@/i18n/I18nProvider";
/** Design screen 19 · Group & corporate enquiry. Pre-filled from the current search and guest. */
import { useState } from "react";
import { useEngine } from "@/hooks/useEngine";
import { useStay } from "@/hooks/useStay";
import { useAppSelector } from "@/store/hooks";
import { useSendEnquiryMutation } from "@/services/api/engineApi";
import { apiErrorMessage } from "@/services/api/errors";
import { isValidEmail, isValidPhone, type Errors } from "@/lib/validation";
import type { EnquiryRequest } from "@/types/engine";
import { BackLink, EngineShell, PageTitle } from "@/components/layout/Shell";
import { StateScreen } from "@/components/engine/StateScreen";
import { FormError } from "@/components/account/OtpStep";
import { Button } from "@/components/ui/Button";
import { Card, CardTitle } from "@/components/ui/Surface";
import { Checkbox, SelectField, TextArea, TextField } from "@/components/ui/Form";

const TYPES: { value: EnquiryRequest["type"]; label: string }[] = [
  { value: "corporate", label: "Corporate travel" },
  { value: "group", label: "Group stay" },
  { value: "wedding", label: "Wedding or event" },
  { value: "other", label: "Something else" },
];

type Field = "fullName" | "email" | "phone" | "dates" | "roomsGuests" | "consent";

export function EnquiryScreen() {
  const t = useT();
  const { href, ids, property } = useEngine();
  const stay = useStay();
  const guest = useAppSelector((s) => s.cart.guest);
  const [form, setForm] = useState({
    type: "corporate" as EnquiryRequest["type"],
    fullName: guest.fullName,
    email: guest.email,
    phone: guest.phone,
    company: "",
    dates: stay.rangeText,
    roomsGuests: stay.guestText,
    requirements: "",
    consent: false,
  });
  const [errors, setErrors] = useState<Errors<Field>>({});
  const [send, sending] = useSendEnquiryMutation();
  const [error, setError] = useState<string | null>(null);
  const [sentId, setSentId] = useState<string | null>(null);
  const set = (patch: Partial<typeof form>) => setForm({ ...form, ...patch });

  if (!property.enquiriesEnabled) {
    return (
      <EngineShell width="narrow">
        <StateScreen
          icon="mail"
          title={t("This hotel takes group requests directly.")}
          body={t("Please call or email the hotel for group and corporate stays.")}
          actions={[
            ...(property.contact.phone ? [{ label: t("Call hotel"), icon: "phone" as const, href: `tel:${property.contact.phone}`, external: true }] : []),
            ...(property.contact.email ? [{ label: t("Email hotel"), icon: "mail" as const, href: `mailto:${property.contact.email}`, external: true }] : []),
            { label: t("Back to the hotel"), href: href("/") },
          ]}
        />
      </EngineShell>
    );
  }

  if (sentId) {
    return (
      <EngineShell width="narrow">
        <StateScreen
          icon="check-circle"
          chip={t("Enquiry sent")}
          chipTone="success"
          title={t("Thank you. The hotel will be in touch.")}
          body={
            <>
              Your reference is <b className="font-mono text-title">{sentId}</b>. The hotel will contact you at {form.email} with availability and a tailored quote.
            </>
          }
          actions={[{ label: t("Back to the hotel"), icon: "arrow-left", href: href("/") }]}
          footnote={t("This is an enquiry, not a confirmed reservation.")}
        />
      </EngineShell>
    );
  }

  async function submit() {
    const found: Errors<Field> = {};
    if (form.fullName.trim().length < 2) found.fullName = "Enter your full name.";
    if (!isValidEmail(form.email)) found.email = "Enter an email address like name@company.com.";
    if (!isValidPhone(form.phone)) found.phone = "Enter a 10-digit mobile number, or a number starting with + and the country code.";
    if (!form.dates.trim()) found.dates = "Tell us when you'd like to stay.";
    if (!form.roomsGuests.trim()) found.roomsGuests = "Tell us how many rooms and guests.";
    if (!form.consent) found.consent = "Please agree so the hotel can reply.";
    setErrors(found);
    if (Object.keys(found).length) return;
    setError(null);
    try {
      const res = await send({
        hid: ids.hid,
        type: form.type,
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        phone: form.phone,
        company: form.company.trim() || undefined,
        dates: form.dates.trim(),
        roomsGuests: form.roomsGuests.trim(),
        requirements: form.requirements.trim() || undefined,
      }).unwrap();
      setSentId(res.enquiryId);
    } catch (e) {
      setError(apiErrorMessage(e as never));
    }
  }

  return (
    <EngineShell width="narrow">
      <div className="flex flex-col gap-6">
        <BackLink href={href("/")}>{t("Back to the hotel")}</BackLink>
        <PageTitle>{t("Group & corporate enquiry")}</PageTitle>
        <Card className="flex flex-col gap-5">
          <CardTitle>{t("A stay for the whole group")}</CardTitle>
          <p className="text-[15px] text-body">{t("Tell us what you have in mind. The hotel will contact you with availability and a tailored quote.")}</p>
          <form
            noValidate
            className="flex flex-col gap-5"
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            <SelectField label={t("Enquiry type")} options={TYPES.map((x) => ({ ...x, label: t(x.label) }))} value={form.type} onChange={(e) => set({ type: e.target.value as EnquiryRequest["type"] })} />
            <TextField label={t("Full name")} required autoComplete="name" value={form.fullName} onChange={(e) => set({ fullName: e.target.value })} error={errors.fullName} />
            <div className="grid gap-5 sm:grid-cols-2">
              <TextField label={t("Work email")} required type="email" autoComplete="email" value={form.email} onChange={(e) => set({ email: e.target.value })} error={errors.email} />
              <TextField label={t("Phone number")} required type="tel" inputMode="tel" autoComplete="tel" placeholder="+91 98765 43210" value={form.phone} onChange={(e) => set({ phone: e.target.value })} error={errors.phone} />
            </div>
            <TextField label={t("Company / organisation")} optional autoComplete="organization" placeholder={t("Company name")} value={form.company} onChange={(e) => set({ company: e.target.value })} />
            <div className="grid gap-5 sm:grid-cols-2">
              <TextField label={t("Stay dates")} required placeholder="10–12 Dec 2026" value={form.dates} onChange={(e) => set({ dates: e.target.value })} error={errors.dates} />
              <TextField label={t("Rooms / guests")} required placeholder="8 rooms · 16 adults" value={form.roomsGuests} onChange={(e) => set({ roomsGuests: e.target.value })} error={errors.roomsGuests} />
            </div>
            <TextArea
              label={t("Requirements")}
              optional
              rows={4}
              maxLength={1000}
              placeholder={t("Breakfast, meeting space and airport transfers")}
              value={form.requirements}
              onChange={(e) => set({ requirements: e.target.value })}
            />
            <Checkbox checked={form.consent} onChange={(v) => set({ consent: v })} error={errors.consent}>
              {t("I agree to be contacted about this enquiry.")}
            </Checkbox>
            <FormError message={error} />
            <Button type="submit" size="lg" block loading={sending.isLoading} icon="mail">
              {t("Send enquiry")}
            </Button>
            <p className="text-[13px] text-muted">{t("This is an enquiry, not a confirmed reservation.")}</p>
          </form>
        </Card>
      </div>
    </EngineShell>
  );
}
