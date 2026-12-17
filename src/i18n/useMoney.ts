"use client";

/**
 * Prices in the guest's chosen currency.
 *   money(paise)    what something costs, shown in the guest's currency ("$170")
 *   charged(paise)  an amount really charged / paid / refunded in rupees: "₹14,175 (≈ $170)"
 */
import { useMemo } from "react";
import { useI18n } from "./I18nProvider";
import { formatCharged, formatMoney } from "./currency";

export function useMoney() {
  const { currency, rates } = useI18n();
  return useMemo(
    () => ({
      currency,
      isINR: currency === "INR",
      money: (paise: number) => formatMoney(paise, currency, rates),
      charged: (paise: number) => formatCharged(paise, currency, rates),
    }),
    [currency, rates],
  );
}
