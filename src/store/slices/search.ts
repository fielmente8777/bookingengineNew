/**
 * The stay being searched: dates and guests per room.
 */
import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { ISODate, RoomGuests } from "../../types/engine.ts";
import { emptyRoom } from "../../lib/occupancy.ts";
import type { EngineParams } from "../../lib/engine-link.ts";

export interface SearchState {
  checkIn: ISODate | null;
  checkOut: ISODate | null;
  rooms: RoomGuests[];
}

export const initialSearch: SearchState = { checkIn: null, checkOut: null, rooms: [emptyRoom()] };

export const searchSlice = createSlice({
  name: "search",
  initialState: initialSearch,
  reducers: {
    datesChosen(state, action: PayloadAction<{ checkIn: ISODate; checkOut: ISODate }>) {
      state.checkIn = action.payload.checkIn;
      state.checkOut = action.payload.checkOut;
    },
    guestsChosen(state, action: PayloadAction<RoomGuests[]>) {
      state.rooms = action.payload.length ? action.payload : [emptyRoom()];
    },
    /**
     * Dates or guests changed from checkout. Unlike datesChosen/guestsChosen the chosen
     * rooms are kept where they still fit (see the cart slice), so the guest stays on the page.
     */
    stayEdited(state, action: PayloadAction<{ checkIn?: ISODate; checkOut?: ISODate; rooms?: RoomGuests[] }>) {
      const p = action.payload;
      if (p.checkIn && p.checkOut) {
        state.checkIn = p.checkIn;
        state.checkOut = p.checkOut;
      }
      if (p.rooms) state.rooms = p.rooms.length ? p.rooms : [emptyRoom()];
    },
    /** A stay passed in the link (hotel website, Google Hotel Ads) fills the search once. */
    stayFromLink(state, action: PayloadAction<Pick<EngineParams, "checkIn" | "checkOut" | "adults" | "children" | "rooms">>) {
      const p = action.payload;
      if (p.checkIn && p.checkOut) {
        state.checkIn = p.checkIn;
        state.checkOut = p.checkOut;
      }
      if (p.adults || p.rooms || p.children) {
        const roomCount = Math.max(1, Math.min(p.rooms ?? 1, p.adults ?? 1));
        const adults = p.adults ?? 2 * roomCount;
        const children = p.children ?? 0;
        state.rooms = Array.from({ length: roomCount }, (_, i) => {
          const a = Math.floor(adults / roomCount) + (i < adults % roomCount ? 1 : 0);
          const c = Math.floor(children / roomCount) + (i < children % roomCount ? 1 : 0);
          return { adults: a, children: c, childAges: Array.from({ length: c }, () => null), infants: 0 };
        });
      }
    },
    /** Another property was opened (EngineGate decides): start a fresh search. */
    searchReset() {
      return initialSearch;
    },
    /** The booking link was opened again (not a refresh): start a fresh stay, nothing left over from last time. */
    newVisit() {
      return initialSearch;
    },
  },
});

export const { datesChosen, guestsChosen, stayEdited, stayFromLink, searchReset, newVisit } = searchSlice.actions;
