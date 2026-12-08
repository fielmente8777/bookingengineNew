/**
 * The guest's own login (mobile number + OTP), used for "My bookings" and to fill
 * the guest form. Separate from hotel staff logins; it only sees this guest's bookings.
 */
import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { GuestSession } from "../../types/engine.ts";

export interface AuthState {
  session: GuestSession | null;
}

const initialState: AuthState = { session: null };

export const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    signedIn(state, action: PayloadAction<GuestSession>) {
      state.session = action.payload;
    },
    signedOut(state) {
      state.session = null;
    },
  },
});

export const { signedIn, signedOut } = authSlice.actions;

export function isSessionValid(session: GuestSession | null, now: number = Date.now()): session is GuestSession {
  return session !== null && new Date(session.expiresAt).getTime() > now;
}
