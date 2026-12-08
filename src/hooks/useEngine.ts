"use client";

import { createContext, useCallback, useContext } from "react";
import type { Property } from "@/types/engine";
import { engineHref, type EngineIds } from "@/lib/engine-link";

export interface EngineContextValue {
  ids: EngineIds;
  property: Property;
}

export const EngineContext = createContext<EngineContextValue | null>(null);

/** The open property and a link builder that keeps ?id=&hid= on every link. */
export function useEngine() {
  const ctx = useContext(EngineContext);
  if (!ctx) throw new Error("useEngine must be used inside <EngineGate>");
  const { ids } = ctx;
  const href = useCallback((path: string, extra?: Record<string, string | undefined>) => engineHref(path, ids, extra), [ids]);
  return { ...ctx, href };
}

/** The open hotel's link builder, or null outside <EngineGate> (the footer on link-problem pages). */
export function useEngineMaybe() {
  const ctx = useContext(EngineContext);
  const ids = ctx?.ids ?? null;
  const href = useCallback((path: string, extra?: Record<string, string | undefined>) => (ids ? engineHref(path, ids, extra) : path), [ids]);
  return ctx ? { ...ctx, href } : null;
}
