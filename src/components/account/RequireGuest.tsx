"use client";

import { useT } from "@/i18n/I18nProvider";
/**
 * Screens that show a guest's own bookings. Without a valid login, or when the server
 * says the login has ended (SIGNED_OUT), the guest goes to /login and comes back here.
 */
import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useEngine } from "@/hooks/useEngine";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { isSessionValid, signedOut } from "@/store/slices/auth";
import { apiErrorCode } from "@/services/api/errors";
import { EngineShell } from "../layout/Shell";
import { Spinner } from "../ui/Surface";

export function RequireGuest({ next, children }: { next: string; children: ReactNode }) {
  const t = useT();
  const session = useAppSelector((s) => s.auth.session);
  const ok = isSessionValid(session);
  const { href } = useEngine();
  const router = useRouter();
  useEffect(() => {
    if (!ok) router.replace(href("/login", { next }));
  }, [ok, router, href, next]);
  if (!ok) {
    return (
      <EngineShell width="narrow">
        <div className="grid place-items-center py-20">
          <Spinner label={t("Opening login")} />
        </div>
      </EngineShell>
    );
  }
  return <>{children}</>;
}

/** Call with a query error: a SIGNED_OUT answer ends the local login too. */
export function useSignOutOn(error: unknown) {
  const dispatch = useAppDispatch();
  const signedOutNow = !!error && apiErrorCode(error as never) === "SIGNED_OUT";
  useEffect(() => {
    if (signedOutNow) dispatch(signedOut());
  }, [signedOutNow, dispatch]);
}
