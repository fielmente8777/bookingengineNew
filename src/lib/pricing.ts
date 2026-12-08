/**
 * PricingCalculator: every price the engine shows comes from this one class.
 *
 * It follows gian-new/docs/BOOKING-ENGINE.md §4 so the screen and the server agree:
 * - per room, per night: base price + extra adults + paid children
 * - an offer (promo) is taken off the night's room price, before tax
 * - GST slab is chosen per night on the price actually charged
 * - every line is rounded once, in paise; totals are sums of rounded lines
 *
 * On the live engine the server's quote is the price of record; this class is used to
 * show prices on room cards before a quote exists, and by the local demo server.
 */
import type {
  CancellationTerms,
  Extra,
  Paise,
  PaymentPlan,
  PaymentSettings,
  QuoteLine,
  RatePlan,
  RoomGuests,
  TaxSlab,
} from "../types/engine.ts";
import { percentOf, sum } from "./money.ts";

export interface NightPrice {
  charged: Paise;
  discount: Paise;
  tax: Paise;
  taxRate: number;
}

export interface RoomStayPrice {
  nights: NightPrice[];
  /** Room charges before discount and tax. */
  subtotal: Paise;
  /** Price before the hotel's offer, when the rate has one. */
  strikeSubtotal?: Paise;
  discount: Paise;
  tax: Paise;
  total: Paise;
}

export interface ExtraContext {
  adults: number;
  nights: number;
  rooms: number;
}

export interface PricedRoomLine {
  label: string;
  rate: RatePlan;
  group: RoomGuests;
}

export interface Breakdown {
  lines: QuoteLine[];
  subtotal: Paise;
  discount: Paise;
  tax: Paise;
  taxLabel: string;
  total: Paise;
}

export class PricingCalculator {
  private readonly slabs: TaxSlab[];
  private readonly extrasTaxRate: number;

  constructor(slabs: TaxSlab[], extrasTaxRate: number) {
    // Lowest limit first; the open-ended slab (upTo: null) last.
    this.slabs = [...slabs].sort((a, b) => (a.upTo ?? Infinity) - (b.upTo ?? Infinity));
    this.extrasTaxRate = extrasTaxRate;
  }

  /** GST rate for one room-night at the price actually charged. */
  taxRateFor(nightPrice: Paise): number {
    const slab = this.slabs.find((s) => s.upTo === null || nightPrice <= s.upTo);
    return slab?.rate ?? 0;
  }

  /** What one night costs for this party, before offers and tax. */
  nightCharge(rate: RatePlan, nightIndex: number, group: RoomGuests): Paise {
    const base = rate.nightly[nightIndex];
    const extraAdults = Math.max(0, group.adults - rate.baseOccupancy);
    const freeSlotsLeft = Math.max(0, rate.baseOccupancy - group.adults);
    const paidChildren = Math.max(0, group.children - freeSlotsLeft);
    return base + extraAdults * rate.extraAdultPerNight + paidChildren * rate.childPerNight;
  }

  /** One room for the whole stay. `promoPercent` is the guest's offer on the room price. */
  roomStay(rate: RatePlan, group: RoomGuests, promoPercent = 0): RoomStayPrice {
    const nights: NightPrice[] = rate.nightly.map((_, i) => {
      const charged = this.nightCharge(rate, i, group);
      const discount = percentOf(charged, promoPercent);
      const taxable = charged - discount;
      const taxRate = this.taxRateFor(taxable);
      return { charged, discount, taxRate, tax: percentOf(taxable, taxRate) };
    });
    const subtotal = sum(nights.map((n) => n.charged));
    const discount = sum(nights.map((n) => n.discount));
    const tax = sum(nights.map((n) => n.tax));
    const strikeSubtotal = rate.strikeNightly
      ? sum(rate.strikeNightly.map((p, i) => p + (this.nightCharge(rate, i, group) - rate.nightly[i])))
      : undefined;
    return { nights, subtotal, strikeSubtotal, discount, tax, total: subtotal - discount + tax };
  }

  extraAmount(extra: Extra, ctx: ExtraContext): Paise {
    switch (extra.pricing) {
      case "per_stay":
        return extra.price;
      case "per_night":
        return extra.price * ctx.nights;
      case "per_adult_per_night":
        return extra.price * ctx.adults * ctx.nights;
    }
  }

  extraTax(amount: Paise): Paise {
    return percentOf(amount, this.extrasTaxRate);
  }

  /** The full price breakdown for a booking. */
  breakdown(rooms: PricedRoomLine[], extras: Extra[], ctx: ExtraContext, promoPercent = 0): Breakdown {
    const lines: QuoteLine[] = [];
    let subtotal = 0;
    let discount = 0;
    let tax = 0;
    const rates = new Set<number>();

    // Rooms with the same rate and the same party are shown as one line.
    const grouped = new Map<string, { label: string; stay: RoomStayPrice; count: number; nightly: Paise[] }>();
    for (const line of rooms) {
      const stay = this.roomStay(line.rate, line.group, promoPercent);
      stay.nights.forEach((n) => rates.add(n.taxRate));
      const key = `${line.label}|${stay.nights.map((n) => n.charged).join(",")}`;
      const prev = grouped.get(key);
      if (prev) {
        prev.count += 1;
        prev.stay = {
          ...prev.stay,
          subtotal: prev.stay.subtotal + stay.subtotal,
          discount: prev.stay.discount + stay.discount,
          tax: prev.stay.tax + stay.tax,
          total: prev.stay.total + stay.total,
        };
      } else {
        grouped.set(key, { label: line.label, stay, count: 1, nightly: stay.nights.map((n) => n.charged) });
      }
    }

    for (const { label, stay, count, nightly } of grouped.values()) {
      const sameEveryNight = nightly.every((p) => p === nightly[0]);
      lines.push({
        kind: "room",
        label: count > 1 ? `${count} × ${label}` : label,
        unitPrice: sameEveryNight ? nightly[0] : undefined,
        quantity: nightly.length,
        amount: stay.subtotal,
      });
      subtotal += stay.subtotal;
      discount += stay.discount;
      tax += stay.tax;
    }

    for (const extra of extras) {
      const amount = this.extraAmount(extra, ctx);
      lines.push({ kind: "extra", label: extra.name, amount });
      subtotal += amount;
      tax += this.extraTax(amount);
      rates.add(this.extrasTaxRate);
    }

    const taxLabel = rates.size === 1 ? `${[...rates][0]}%` : "GST";
    return { lines, subtotal, discount, tax, taxLabel, total: subtotal - discount + tax };
  }

  /** Pay in full, pay part now, or pay at the hotel, as the property allows. */
  paymentPlans(total: Paise, settings: PaymentSettings): PaymentPlan[] {
    return settings.options.map((option) => {
      if (option === "full") return { option, payNow: total, dueAtHotel: 0 };
      if (option === "hotel") return { option, payNow: 0, dueAtHotel: total };
      const deposit = settings.partAmount ?? percentOf(total, settings.partPercent ?? 25);
      const payNow = Math.min(deposit, total);
      return { option, payNow, dueAtHotel: total - payNow };
    });
  }

  /**
   * What is charged when cancelling after the free window: the first night of the
   * most expensive room line, with its tax. Matches "one night is charged".
   */
  firstNightCharge(rate: RatePlan, group: RoomGuests): Paise {
    const charged = this.nightCharge(rate, 0, group);
    return charged + percentOf(charged, this.taxRateFor(charged));
  }
}

/** The strictest of several rates' cancellation terms (a booking is as strict as its strictest room). */
export function strictestTerms(terms: CancellationTerms[]): CancellationTerms {
  const nonRefundable = terms.find((t) => !t.refundable);
  if (nonRefundable) return nonRefundable;
  return [...terms].sort((a, b) => (a.freeUntil ?? "").localeCompare(b.freeUntil ?? ""))[0];
}
