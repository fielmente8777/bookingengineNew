/**
 * Which hotel this engine tab belongs to (from ?id=&hid= in the URL).
 * Changing hotel clears the stay and the cart in their own slices.
 */
import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { EngineIds } from "../../lib/engine-link.ts";

export interface EngineState {
  ids: EngineIds | null;
}

const initialState: EngineState = { ids: null };

export const engineSlice = createSlice({
  name: "engine",
  initialState,
  reducers: {
    /** Same hid as before keeps the stay; another hid starts fresh (see search/cart). */
    propertyOpened(state, action: PayloadAction<EngineIds>) {
      state.ids = action.payload;
    },
  },
});

export const { propertyOpened } = engineSlice.actions;

/** True when the URL points at a different property than the one in the saved session. */
export function isOtherProperty(current: EngineIds | null, next: EngineIds): boolean {
  return current !== null && (current.hid !== next.hid || current.ndid !== next.ndid);
}
