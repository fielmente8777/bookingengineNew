/**
 * Saves the guest's progress so a refresh, a back button or a payment redirect never
 * loses it. Stay + cart live in sessionStorage (this tab only); the guest login lives
 * in localStorage (until it expires). A saved shape from an older build is ignored.
 */
import type { AppStore, PersistedState } from "./store";
import { initialCart } from "./slices/cart";
import { initialSearch } from "./slices/search";

const SESSION_KEY = "ez-engine:v1";
const AUTH_KEY = "ez-guest:v1";

function read<T>(storage: Storage, key: string): T | null {
  try {
    const raw = storage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function loadPersisted(): Partial<PersistedState> | undefined {
  if (typeof window === "undefined") return undefined;
  const session = read<Pick<PersistedState, "engine" | "search" | "cart">>(window.sessionStorage, SESSION_KEY);
  const auth = read<PersistedState["auth"]>(window.localStorage, AUTH_KEY);
  const out: Partial<PersistedState> = {};
  if (session?.search && Array.isArray(session.search.rooms) && session.cart && Array.isArray(session.cart.selections)) {
    out.engine = session.engine;
    out.search = { ...initialSearch, ...session.search };
    out.cart = { ...initialCart, ...session.cart, guest: { ...initialCart.guest, ...session.cart.guest } };
  }
  if (auth?.session && new Date(auth.session.expiresAt).getTime() > Date.now()) out.auth = auth;
  return out;
}

/** Writes the slices after changes, at most every 300 ms. */
export function persistStore(store: AppStore): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let last: unknown[] = [];
  const write = () => {
    timer = null;
    const s = store.getState();
    try {
      window.sessionStorage.setItem(SESSION_KEY, JSON.stringify({ engine: s.engine, search: s.search, cart: s.cart }));
      if (s.auth.session) window.localStorage.setItem(AUTH_KEY, JSON.stringify(s.auth));
      else window.localStorage.removeItem(AUTH_KEY);
    } catch {
      // Private mode or a full storage: the engine still works, just without saving.
    }
  };
  return store.subscribe(() => {
    const s = store.getState();
    const now = [s.engine, s.search, s.cart, s.auth];
    if (now.every((v, i) => v === last[i])) return;
    last = now;
    timer ??= setTimeout(write, 300);
  });
}
