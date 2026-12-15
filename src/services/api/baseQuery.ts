/**
 * One base query for every API call.
 *
 * Live: HTTP to gian-new at `${API_URL}/api/v1/public/…` (NEXT_PUBLIC_API_URL), with the
 * account and property on every call, the guest's token when signed in, a 20 s timeout,
 * and gian-new's error body passed through.
 * Demo: the in-browser DemoEngineServer, same paths and shapes. It is imported lazily,
 * so the live site never downloads it.
 */
import { fetchBaseQuery, type BaseQueryFn, type FetchArgs, type FetchBaseQueryError } from "@reduxjs/toolkit/query/react";
import { API_URL, IS_DEMO } from "@/config";
import type { DemoEngineServer } from "@/services/demo/server";

interface StateWithAuth {
  auth: { session: { token: string } | null };
  engine: { ids: { ndid: string; hid: string } | null };
}

const http = fetchBaseQuery({
  baseUrl: `${API_URL}/api/v1/public`,
  timeout: 20_000,
  prepareHeaders(headers, { getState }) {
    const token = (getState() as StateWithAuth).auth.session?.token;
    if (token) headers.set("authorization", `Bearer ${token}`);
    return headers;
  },
});

let demo: Promise<DemoEngineServer> | null = null;

/** The demo server, shared by the whole tab and saved to sessionStorage. */
export function demoServer(): Promise<DemoEngineServer> {
  demo ??= import("@/services/demo/server").then(
    ({ DemoEngineServer }) => new DemoEngineServer({ store: typeof window !== "undefined" ? window.sessionStorage : undefined }),
  );
  return demo;
}

/**
 * Live calls name the hotel on every request (?ndid=&hid=): the same hid can exist under
 * several accounts. gian-new answers { success, data }; screens get `data` itself.
 */
async function live(args: string | FetchArgs, api: Parameters<BaseQueryFn>[1], extra: object) {
  const req: FetchArgs = typeof args === "string" ? { url: args } : { ...args };
  const ids = (api.getState() as StateWithAuth).engine.ids;
  // no hotel open (the home page): guest login and bookings are Eazotel-wide
  req.params = ids ? { ndid: ids.ndid, hid: ids.hid, ...(req.params ?? {}) } : { ndid: "all", ...(req.params ?? {}) };
  const res = await http(req, api, extra);
  if ("data" in res && res.data && typeof res.data === "object" && (res.data as { success?: unknown }).success === true) {
    return { ...res, data: (res.data as { data: unknown }).data };
  }
  return res;
}

export const engineBaseQuery: BaseQueryFn<string | FetchArgs, unknown, FetchBaseQueryError> = async (args, api, extra) => {
  if (!IS_DEMO) return live(args, api, extra);

  const req = typeof args === "string" ? { url: args } : args;
  const headers: Record<string, string> = {};
  new Headers(req.headers as HeadersInit | undefined).forEach((value, key) => {
    headers[key === "idempotency-key" ? "Idempotency-Key" : key] = value;
  });
  const token = (api.getState() as StateWithAuth).auth.session?.token;
  if (token) headers.authorization = `Bearer ${token}`;
  // like live calls: the open hotel's ids on every request (calls that name them keep theirs)
  const ids = (api.getState() as StateWithAuth).engine.ids;
  const params = ids ? { ndid: ids.ndid, hid: ids.hid, ...(req.params ?? {}) } : req.params;
  const server = await demoServer();
  const res = await server.handle({ url: req.url, method: req.method, params, body: req.body, headers });
  return "error" in res ? { error: { status: res.error.status, data: res.error.data } } : { data: res.data };
};
