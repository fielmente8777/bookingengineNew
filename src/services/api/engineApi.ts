/**
 * engineApi: every call the booking engine makes, as RTK Query endpoints.
 *
 * RTK Query gives each screen caching (the property is fetched once per tab), request
 * de-duplication, loading/error flags, and re-fetching after a booking changes.
 * Paths are relative to gian-new's /api/v1/public (see src/types/engine.ts).
 */
import { createApi } from "@reduxjs/toolkit/query/react";
import { engineBaseQuery } from "./baseQuery";
import type {
  AvailabilityResponse,
  BookingSummary,
  CalendarDay,
  CancellationPreview,
  CreateBookingRequest,
  CreateBookingResponse,
  EnquiryRequest,
  Extra,
  GuestSession,
  HotelHit,
  Property,
  PropertyLocation,
  Quote,
  QuoteRequest,
  RazorpayOrder,
} from "@/types/engine";
import type { AgentChatRequest, AgentChatResponse, AgentHistory, AgentProfile } from "@/types/agent";

export interface OtpSent {
  sentTo: string;
  resendAfterSeconds: number;
}

export const engineApi = createApi({
  reducerPath: "engineApi",
  baseQuery: engineBaseQuery,
  tagTypes: ["Booking"],
  // Rates change; don't show a cached availability answer older than a minute.
  keepUnusedDataFor: 60,
  endpoints: (b) => ({
    // ---------------------------------------------------------------- property
    getProperty: b.query<Property, { ndid: string; hid: string }>({
      query: ({ ndid, hid }) => ({ url: "booking/property", params: { ndid, hid } }),
      keepUnusedDataFor: 600,
    }),
    /** Eazotel-wide hotel search (home page, no hotel open). */
    searchHotels: b.query<HotelHit[], { q: string }>({
      query: ({ q }) => ({ url: "booking/hotels", params: { q } }),
      transformResponse: (r: { hotels: HotelHit[] }) => r.hotels,
      keepUnusedDataFor: 120,
    }),
    getLocations: b.query<PropertyLocation[], { ndid: string }>({
      query: ({ ndid }) => ({ url: "booking/locations", params: { ndid } }),
      transformResponse: (r: { locations: PropertyLocation[] }) => r.locations,
      keepUnusedDataFor: 600,
    }),
    getExtras: b.query<Extra[], { hid: string }>({
      query: ({ hid }) => ({ url: "booking/extras", params: { hid } }),
      transformResponse: (r: { extras: Extra[] }) => r.extras,
      keepUnusedDataFor: 600,
    }),
    getCalendar: b.query<CalendarDay[], { hid: string; from: string; to: string }>({
      query: (p) => ({ url: "booking/calendar", params: p }),
      transformResponse: (r: { days: CalendarDay[] }) => r.days,
    }),
    getAvailability: b.query<AvailabilityResponse, { hid: string; checkIn: string; checkOut: string; rooms: string }>({
      query: (p) => ({ url: "booking/availability", params: p }),
      keepUnusedDataFor: 30,
    }),
    getQuote: b.query<Quote, QuoteRequest>({
      query: (body) => ({ url: "booking/quote", method: "POST", body }),
      keepUnusedDataFor: 0,
    }),
    sendEnquiry: b.mutation<{ enquiryId: string }, EnquiryRequest>({
      query: (body) => ({ url: "booking/enquiries", method: "POST", body }),
    }),

    // ---------------------------------------------------------------- AI booking assistant
    /** One guest message (or button) to the booking assistant; answers its reply and cards. */
    agentChat: b.mutation<AgentChatResponse, AgentChatRequest>({
      query: (body) => ({ url: "booking-agent/chat", method: "POST", body }),
    }),
    /** The hotel's chatbot look (name, photo, colours) and whether to show the chat at all. */
    agentProfile: b.query<AgentProfile, { ndid: string; hid: string }>({
      // the ids are the cache key: another hotel opened in this tab gets its own look
      query: ({ ndid, hid }) => ({ url: "booking-agent/profile", params: { ndid, hid } }),
      keepUnusedDataFor: 600,
    }),
    /** The chat so far, to show it again after a reload. */
    agentHistory: b.query<AgentHistory, { sessionToken: string }>({
      query: ({ sessionToken }) => ({ url: "booking-agent/session", headers: { "X-Agent-Session": sessionToken } }),
      keepUnusedDataFor: 0,
    }),

    // ---------------------------------------------------------------- booking
    createBooking: b.mutation<CreateBookingResponse, CreateBookingRequest & { idempotencyKey: string }>({
      query: ({ idempotencyKey, ...body }) => ({
        url: "bookings",
        method: "POST",
        body,
        headers: { "Idempotency-Key": idempotencyKey },
      }),
      invalidatesTags: ["Booking"],
    }),
    /** The booking just made, read with its access token (processing/confirmation). */
    getBookingByToken: b.query<BookingSummary, { ref: string; token: string }>({
      query: ({ ref, token }) => ({ url: `bookings/${encodeURIComponent(ref)}`, params: { token } }),
      providesTags: (_r, _e, a) => [{ type: "Booking", id: a.ref }],
      keepUnusedDataFor: 0,
    }),
    retryPayment: b.mutation<RazorpayOrder, { ref: string; token: string }>({
      query: ({ ref, token }) => ({ url: `bookings/${encodeURIComponent(ref)}/payment-order`, method: "POST", params: { token } }),
    }),

    // ---------------------------------------------------------------- guest
    sendOtp: b.mutation<OtpSent, { phone: string }>({
      query: (body) => ({ url: "guest/otp", method: "POST", body }),
    }),
    verifyOtp: b.mutation<GuestSession, { phone: string; code: string }>({
      query: (body) => ({ url: "guest/verify", method: "POST", body }),
      invalidatesTags: ["Booking"],
    }),
    register: b.mutation<OtpSent, { fullName: string; email: string; phone: string; marketing: boolean }>({
      query: (body) => ({ url: "guest/register", method: "POST", body }),
    }),
    myBookings: b.query<BookingSummary[], void>({
      query: () => "guest/bookings",
      transformResponse: (r: { bookings: BookingSummary[] }) => r.bookings,
      providesTags: (r) => [...(r ?? []).map((x) => ({ type: "Booking" as const, id: x.bookingRef })), { type: "Booking", id: "LIST" }],
    }),
    getMyBooking: b.query<BookingSummary, string>({
      query: (ref) => `guest/bookings/${encodeURIComponent(ref)}`,
      providesTags: (_r, _e, ref) => [{ type: "Booking", id: ref }],
    }),
    getCancellation: b.query<CancellationPreview, string>({
      query: (ref) => `guest/bookings/${encodeURIComponent(ref)}/cancellation`,
      keepUnusedDataFor: 0,
    }),
    requestCancelOtp: b.mutation<OtpSent, string>({
      query: (ref) => ({ url: `guest/bookings/${encodeURIComponent(ref)}/cancel-otp`, method: "POST" }),
    }),
    cancelBooking: b.mutation<CancellationPreview, { ref: string; code: string; reason?: string }>({
      query: ({ ref, ...body }) => ({ url: `guest/bookings/${encodeURIComponent(ref)}/cancel`, method: "POST", body }),
      invalidatesTags: (_r, _e, a) => [{ type: "Booking", id: a.ref }, { type: "Booking", id: "LIST" }],
    }),
  }),
});

export const {
  useGetPropertyQuery,
  useGetLocationsQuery,
  useSearchHotelsQuery,
  useGetExtrasQuery,
  useGetCalendarQuery,
  useGetAvailabilityQuery,
  useGetQuoteQuery,
  useSendEnquiryMutation,
  useAgentChatMutation,
  useAgentProfileQuery,
  useLazyAgentHistoryQuery,
  useCreateBookingMutation,
  useGetBookingByTokenQuery,
  useRetryPaymentMutation,
  useSendOtpMutation,
  useVerifyOtpMutation,
  useRegisterMutation,
  useMyBookingsQuery,
  useGetMyBookingQuery,
  useGetCancellationQuery,
  useRequestCancelOtpMutation,
  useCancelBookingMutation,
} = engineApi;
