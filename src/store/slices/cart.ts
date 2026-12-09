/**
 * The booking being put together: chosen rooms and rates, extras, promo code,
 * guest details, payment choice, and the hold timer.
 *
 * Changing dates or guests clears the chosen rooms (prices and availability change),
 * but keeps the guest's typed details.
 */
import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { GuestDetails, PaymentOption, Selection } from "../../types/engine.ts";
import { datesChosen, guestsChosen, newVisit, searchReset, stayEdited } from "./search.ts";

/** How long a guest has from "Continue" on the rooms page to paying. */
/** The rate is held this long once the guest leaves the property page (the design's "Rate held for 14:52"). */
export const HOLD_MINUTES = 15;

export interface CartState {
  selections: Selection[];
  extras: string[];
  /** Details an extra needs, by extra id (e.g. flight number for a pickup). */
  extraDetails: Record<string, string>;
  promoCode: string | null;
  guest: GuestDetails;
  acceptedTerms: boolean;
  payment: PaymentOption | null;
  /** When the booking session ends (ISO time). Null until the guest leaves the rooms page. */
  holdExpiresAt: string | null;
  /** Booking just made in this tab, for the processing/confirmation screens. */
  lastBooking: { ref: string; token: string } | null;
}

export const emptyGuest: GuestDetails = {
  fullName: "",
  email: "",
  phone: "",
  otherGuests: [],
  arrivalTime: "",
  specialRequests: "",
  companyName: "",
  gstNumber: "",
};

export const initialCart: CartState = {
  selections: [],
  extras: [],
  extraDetails: {},
  promoCode: null,
  guest: emptyGuest,
  acceptedTerms: false,
  payment: null,
  holdExpiresAt: null,
  lastBooking: null,
};

function clearRooms(state: CartState) {
  state.selections = [];
  state.holdExpiresAt = null;
}

/**
 * Checkout edits keep the chosen rooms when they still fit: new dates keep them as they are
 * (the server re-prices and says if a room is gone); a new room count keeps a single rate
 * with its quantity changed, and clears a mix of rates.
 */
function keepRoomsAfterEdit(state: CartState, roomCount: number | null) {
  if (roomCount === null || roomsSelected(state.selections) === roomCount) return;
  if (state.selections.length === 1) state.selections = [{ ...state.selections[0], qty: roomCount }];
  else clearRooms(state);
}

export const cartSlice = createSlice({
  name: "cart",
  initialState: initialCart,
  reducers: {
    /** Sets how many rooms of one rate are wanted (0 removes it). */
    quantitySet(state, action: PayloadAction<Selection & { maxTotal?: number }>) {
      const { roomTypeId, ratePlanId, qty } = action.payload;
      const rest = state.selections.filter((s) => !(s.roomTypeId === roomTypeId && s.ratePlanId === ratePlanId));
      state.selections = qty > 0 ? [...rest, { roomTypeId, ratePlanId, qty }] : rest;
    },
    roomTypeRemoved(state, action: PayloadAction<string>) {
      state.selections = state.selections.filter((s) => s.roomTypeId !== action.payload);
    },
    selectionsCleared(state) {
      clearRooms(state);
    },
    extraToggled(state, action: PayloadAction<string>) {
      const id = action.payload;
      state.extras = state.extras.includes(id) ? state.extras.filter((e) => e !== id) : [...state.extras, id];
    },
    extraDetailSet(state, action: PayloadAction<{ id: string; value: string }>) {
      state.extraDetails[action.payload.id] = action.payload.value;
    },
    promoSet(state, action: PayloadAction<string | null>) {
      const code = action.payload?.trim().toUpperCase();
      state.promoCode = code ? code : null;
    },
    guestUpdated(state, action: PayloadAction<Partial<GuestDetails>>) {
      state.guest = { ...state.guest, ...action.payload };
    },
    termsAccepted(state, action: PayloadAction<boolean>) {
      state.acceptedTerms = action.payload;
    },
    paymentChosen(state, action: PayloadAction<PaymentOption>) {
      state.payment = action.payload;
    },
    holdStarted(state, action: PayloadAction<string>) {
      state.holdExpiresAt = action.payload;
    },
    /**
     * The booking exists (payment may still be due). The cart is kept, so a failed
     * payment can be retried without choosing everything again.
     */
    bookingCreated(state, action: PayloadAction<{ ref: string; token: string }>) {
      state.lastBooking = action.payload;
    },
    /** The booking is confirmed: empty the cart for the next stay, keep the guest's details. */
    bookingConfirmed(state) {
      return { ...initialCart, guest: state.guest, lastBooking: state.lastBooking };
    },
    cartReset() {
      return initialCart;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(datesChosen, clearRooms)
      .addCase(guestsChosen, clearRooms)
      .addCase(stayEdited, (state, action) => keepRoomsAfterEdit(state, action.payload.rooms ? Math.max(1, action.payload.rooms.length) : null))
      .addCase(searchReset, () => initialCart)
      // a fresh visit keeps only what the guest typed about themselves
      .addCase(newVisit, (state) => ({ ...initialCart, guest: state.guest }));
  },
});

export const {
  quantitySet,
  roomTypeRemoved,
  selectionsCleared,
  extraToggled,
  extraDetailSet,
  promoSet,
  guestUpdated,
  termsAccepted,
  paymentChosen,
  holdStarted,
  bookingCreated,
  bookingConfirmed,
  cartReset,
} = cartSlice.actions;

export function roomsSelected(selections: Selection[]): number {
  return selections.reduce((n, s) => n + s.qty, 0);
}

export function isHoldExpired(holdExpiresAt: string | null, now: number = Date.now()): boolean {
  return holdExpiresAt !== null && new Date(holdExpiresAt).getTime() <= now;
}
