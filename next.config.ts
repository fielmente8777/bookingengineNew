import type { NextConfig } from "next";
import { IMAGE_HOSTS } from "./src/lib/image-hosts.ts";

/**
 * Deployed on Vercel. The hotel is chosen by the query string, the same as the old engine:
 *   https://engine.eazotel.com/?id=<ndid>&hid=<hid>
 *
 * STATIC_EXPORT=1 builds plain files into out/ instead (no image server, no headers).
 * The e2e test uses it; it also still works for an S3 bucket if ever needed.
 */
const staticExport = process.env.STATIC_EXPORT === "1";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Razorpay Checkout needs the Payment Request API; nothing here needs camera, mic or location.
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(self \"https://checkout.razorpay.com\" \"https://api.razorpay.com\")" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  // Guest pages and booking details must never be indexed.
  { key: "X-Robots-Tag", value: "noindex, nofollow" },
];

const nextConfig: NextConfig = {
  // Every screen is a folder (/rooms/, /book/payment/); links are built with the slash.
  trailingSlash: true,
  poweredByHeader: false,
  ...(staticExport
    ? { output: "export", images: { unoptimized: true } }
    : {
        images: {
          remotePatterns: IMAGE_HOSTS.map((hostname) => ({ protocol: "https", hostname, pathname: "/**" })),
          // Only optimise our own demo photos locally, and without query strings.
          localPatterns: [{ pathname: "/demo/**", search: "" }],
          qualities: [75],
          formats: ["image/avif", "image/webp"],
        },
        async headers() {
          return [{ source: "/:path*", headers: securityHeaders }];
        },
      }),
};

export default nextConfig;
