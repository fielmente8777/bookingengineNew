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
  /** "end": the dropdown is as wide as the search card it opens from (a right-hand column) */
  align?: "start" | "end";
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  return mode === "popover" ? (
    <Popover onClose={onClose} title={title} fill={align === "end"}>
      {children}
    </Popover>
  ) : (
    <Overlay open onClose={onClose} title={title} width="compact">
      {children}
    </Overlay>
  );
}
