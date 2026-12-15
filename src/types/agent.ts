/**
 * The booking assistant's chat contract: gian-new's /api/v1/public/booking-agent/*
 * (modules/hotel-booking/types/booking-state.types.ts). Keep the two in step.
 *
 * Every price, availability and status in a card comes from the booking engine itself, never
 * from the AI's text. Money is integer paise.
 */
import type { Paise, PaymentOption, RazorpayOrder } from "./engine";

export type AgentAction =
  | { type: "select_room"; roomTypeId: string; ratePlanId: string }
  | { type: "choose_payment"; paymentOption: PaymentOption }
  | { type: "confirm_booking"; confirmationId: string }
  | { type: "reject_booking" }
  | { type: "payment_submitted" }
  | { type: "payment_dismissed" }
  | { type: "retry_payment" }
  | { type: "new_search" };

export interface AgentPriceLine {
  label: string;
  unitPrice?: Paise;
  quantity?: number;
  amount: Paise;
}

export type AgentCard =
  | {
      type: "rooms";
      checkIn: string;
      checkOut: string;
      nights: number;
      roomsNeeded: number;
      rooms: {
        roomTypeId: string;
        name: string;
        beds: string;
        maxOccupancy: number;
        photo?: string;
        highlights: string[];
        unitsLeft: number;
        fits: boolean;
        ratePlans: { ratePlanId: string; name: string; mealLabel: string; stayPrice: Paise; refundable: boolean; cancellationText: string }[];
      }[];
    }
  | { type: "alternatives"; dates: { checkIn: string; checkOut: string }[] }
  | {
      type: "summary";
      confirmationId: string;
      hotelName: string;
      checkIn: string;
      checkOut: string;
      nights: number;
      guestsLabel: string;
      roomName: string;
      ratePlanName: string;
      roomsCount: number;
      lines: AgentPriceLine[];
      subtotal: Paise;
      discount: Paise;
      tax: Paise;
      taxLabel: string;
      total: Paise;
      paymentOption: PaymentOption;
      payNow: Paise;
      dueAtHotel: Paise;
      cancellationText: string;
      guest: { fullName: string; phone: string; email: string };
      expiresAt: string;
    }
  | { type: "payment_options"; options: { option: PaymentOption; payNow: Paise; dueAtHotel: Paise }[] }
  | { type: "payment"; bookingRef: string; order: RazorpayOrder; guest: { name: string; email: string; phone: string }; hotelName: string }
  | {
      type: "booking";
      bookingRef: string;
      status: string;
      checkIn: string;
      checkOut: string;
      total: Paise;
      paid: Paise;
      due: Paise;
      /** paid online: the invoice can be downloaded from the chat */
      invoice?: boolean;
    }
  | { type: "handover"; contact: { phone?: string; whatsapp?: string; email?: string } }
  | { type: "quick_replies"; options: string[] };

export interface AgentMessage {
  role: "guest" | "agent";
  text: string;
  cards?: AgentCard[];
  at: string;
}

export interface AgentState {
  step: "collecting_stay" | "choosing_room" | "collecting_guest" | "awaiting_confirmation" | "awaiting_payment" | "confirmed" | "handed_over";
  checkIn: string | null;
  checkOut: string | null;
  adults: number | null;
  children: number;
  bookingRef: string | null;
  bookingStatus: string | null;
  paymentStatus: string | null;
}

export interface AgentChatRequest {
  sessionToken?: string;
  message?: string;
  action?: AgentAction;
}

export interface AgentChatResponse {
  sessionToken: string;
  reply: AgentMessage;
  state: AgentState;
}

export interface AgentHistory {
  messages: AgentMessage[];
  state: AgentState;
}

/** GET /public/booking-agent/profile: the hotel's website chatbot look, and whether the chat is on. */
export interface AgentProfile {
  /** false: no chat button (switched off, no AI, or paused by Eazotel staff) */
  available: boolean;
  botName: string | null;
  description: string | null;
  avatarUrl: string | null;
  welcomeMessage: string | null;
  /** null: the engine's own colours */
  theme: { primary: string; onPrimary: string; accent: string; onAccent: string } | null;
  contact: { phone: string | null; email: string | null };
  showBranding: boolean;
}
