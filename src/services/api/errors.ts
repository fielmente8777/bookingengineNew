/**
 * Turns any RTK Query error into something to show a guest.
 * gian-new answers errors as { error: { code, message } }.
 */
import type { FetchBaseQueryError } from "@reduxjs/toolkit/query";
import type { SerializedError } from "@reduxjs/toolkit";
import type { ApiErrorBody } from "@/types/engine";

export type AnyApiError = FetchBaseQueryError | SerializedError | undefined;

function body(error: AnyApiError): ApiErrorBody["error"] | null {
  if (!error || !("status" in error)) return null;
  const data = error.data as Partial<ApiErrorBody> | undefined;
  return data?.error && typeof data.error.message === "string" ? data.error : null;
}

export function apiErrorCode(error: AnyApiError): string | null {
  if (!error) return null;
  if ("status" in error && (error.status === "FETCH_ERROR" || error.status === "TIMEOUT_ERROR")) return "NETWORK";
  return body(error)?.code ?? null;
}

export function apiErrorStatus(error: AnyApiError): number | null {
  return error && "status" in error && typeof error.status === "number" ? error.status : null;
}

/** A sentence a guest can act on. Never a stack trace or a raw status code. */
export function apiErrorMessage(error: AnyApiError, fallback = "Something went wrong. Please try again."): string {
  if (!error) return fallback;
  if (apiErrorCode(error) === "NETWORK") return "We couldn't reach the hotel's booking service. Check your connection and try again.";
  return body(error)?.message ?? fallback;
}
