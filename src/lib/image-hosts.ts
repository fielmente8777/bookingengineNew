/**
 * Where hotel photos live. Vercel's image optimizer resizes only these (next.config.ts);
 * a photo from any other host is shown as-is, so a hotel's own link never breaks.
 */
const DEFAULT_HOSTS = [
  "media.eazotel.com",
  "eazotel-clients-images.s3.ap-south-1.amazonaws.com",
  "eazotel-clients-images.s3.amazonaws.com",
  "eazotel-client-images.s3.ap-south-1.amazonaws.com",
];

/** NEXT_PUBLIC_IMAGE_HOSTS: comma-separated host names; empty = the defaults above. */
const fromEnv = (process.env.NEXT_PUBLIC_IMAGE_HOSTS ?? "")
  .split(",")
  .map((h) => h.trim().toLowerCase())
  .filter(Boolean);
export const IMAGE_HOSTS: readonly string[] = fromEnv.length ? fromEnv : DEFAULT_HOSTS;

/** True for local files (/demo/…) and the hosts above. */
export function isOptimizable(src: string): boolean {
  if (src.startsWith("/")) return !src.startsWith("//");
  try {
    const url = new URL(src);
    return url.protocol === "https:" && IMAGE_HOSTS.includes(url.hostname);
  } catch {
    return false;
  }
}
