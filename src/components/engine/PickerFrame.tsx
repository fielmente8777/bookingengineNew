"use client";

import type { ReactNode } from "react";
import { Overlay, Popover } from "../ui/Surface";

/** Dates and guests: a dropdown under the search fields, or a window when opened from elsewhere. */
export function PickerFrame({
  mode,
  align = "start",
  onClose,
  title,
  children,
}: {
  mode: "popover" | "dialog";
  /** "end": the dropdown lines up with the right edge (the search card in a right-hand column) */
  align?: "start" | "end";
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  return mode === "popover" ? (
    <Popover onClose={onClose} title={title} className={align === "end" ? "sm:left-auto sm:right-0" : undefined}>
      {children}
    </Popover>
  ) : (
    <Overlay open onClose={onClose} title={title}>
      {children}
    </Overlay>
  );
}
