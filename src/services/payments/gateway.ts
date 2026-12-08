/**
 * Opening the payment provider.
 *
 * The browser never decides that a booking is paid. It opens the provider's checkout,
 * and when the guest finishes it goes to the "Processing payment" screen, which asks
 * gian-new for the booking's status. gian-new confirms the booking only from what the
 * hotel's Razorpay account itself answers (server to Razorpay, with the hotel's secret),
 * so a tampered browser can't mark a booking paid (nexon's hole C2).
 */
import type { RazorpayOrder } from "@/types/engine";
import { IS_DEMO, RAZORPAY_CHECKOUT_URL } from "@/config";

export type CheckoutOutcome = "submitted" | "dismissed" | "unavailable";

export interface CheckoutContext {
  bookingRef: string;
  propertyName: string;
  guest: { name: string; email: string; phone: string };
}

export interface PaymentGateway {
  open(order: RazorpayOrder, ctx: CheckoutContext): Promise<CheckoutOutcome>;
}

interface RazorpayInstance {
  open(): void;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
  }
}

export class RazorpayGateway implements PaymentGateway {
  private loading: Promise<boolean> | null = null;

  private load(): Promise<boolean> {
    if (window.Razorpay) return Promise.resolve(true);
    this.loading ??= new Promise((resolve) => {
      const script = document.createElement("script");
      script.src = RAZORPAY_CHECKOUT_URL;
      script.async = true;
      script.onload = () => resolve(!!window.Razorpay);
      script.onerror = () => {
        this.loading = null;
        resolve(false);
      };
      document.head.appendChild(script);
    });
    return this.loading;
  }

  async open(order: RazorpayOrder, ctx: CheckoutContext): Promise<CheckoutOutcome> {
    if (!(await this.load()) || !window.Razorpay) return "unavailable";
    return new Promise((resolve) => {
      const rzp = new window.Razorpay!({
        key: order.keyId,
        order_id: order.orderId,
        amount: order.amount,
        currency: order.currency,
        name: ctx.propertyName,
        description: `Booking ${ctx.bookingRef}`,
        prefill: { name: ctx.guest.name, email: ctx.guest.email, contact: ctx.guest.phone },
        notes: { bookingRef: ctx.bookingRef },
        theme: { color: "#0d54eb" },
        // The result is checked on the server; the browser only moves on.
        handler: () => resolve("submitted"),
        modal: { ondismiss: () => resolve("dismissed"), confirm_close: true },
      });
      // A failed attempt keeps Razorpay's window open so the guest can try another
      // method there; closing it resolves "dismissed".
      rzp.open();
    });
  }
}

/**
 * Demo provider: no real money. The payment succeeds, unless the guest's email starts
 * with "fail", which shows the "Payment failed" screen.
 */
export class DemoGateway implements PaymentGateway {
  async open(_order: RazorpayOrder, ctx: CheckoutContext): Promise<CheckoutOutcome> {
    const { demoServer } = await import("@/services/api/baseQuery");
    const server = await demoServer();
    const fail = ctx.guest.email.toLowerCase().startsWith("fail");
    // Like a real webhook, the result lands a moment after the guest returns.
    setTimeout(() => server.completePayment(ctx.bookingRef, !fail), 1500);
    return "submitted";
  }
}

let gateway: PaymentGateway | null = null;

export function paymentGateway(): PaymentGateway {
  gateway ??= IS_DEMO ? new DemoGateway() : new RazorpayGateway();
  return gateway;
}
