"use client";

/** Old engine paths (from earlier links) forward to where that step lives now, keeping ?id=&hid=. */
import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEngine } from "@/hooks/useEngine";
import { Spinner } from "@/components/ui/Surface";

export function RedirectScreen({ to, hash }: { to: string; hash?: string }) {
  const router = useRouter();
  const { href } = useEngine();
  const params = useSearchParams();
  useEffect(() => {
    const extra = Object.fromEntries([...params.entries()].filter(([k]) => k !== "id" && k !== "hid"));
    router.replace(href(to, extra) + (hash ? `#${hash}` : ""));
  }, [router, href, to, hash, params]);
  return (
    <div className="grid min-h-dvh place-items-center">
      <Spinner label="" />
    </div>
  );
}
