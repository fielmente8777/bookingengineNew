/**
 * The Redux store: four small slices for what the guest is doing, plus RTK Query's
 * cache for everything that comes from the server.
 *
 * A new store is made per browser tab (StoreProvider). The stay and cart are saved to
 * sessionStorage, so a refresh or the back button never loses the guest's choices;
 * the guest login is saved to localStorage so it lasts between visits.
 */
import { combineReducers, configureStore } from "@reduxjs/toolkit";
import { engineApi } from "@/services/api/engineApi";
import { engineSlice } from "./slices/engine";
import { searchSlice } from "./slices/search";
import { cartSlice } from "./slices/cart";
import { authSlice } from "./slices/auth";

const rootReducer = combineReducers({
  [engineSlice.name]: engineSlice.reducer,
  [searchSlice.name]: searchSlice.reducer,
  [cartSlice.name]: cartSlice.reducer,
  [authSlice.name]: authSlice.reducer,
  [engineApi.reducerPath]: engineApi.reducer,
});

export type RootState = ReturnType<typeof rootReducer>;
export type PersistedState = Pick<RootState, "engine" | "search" | "cart" | "auth">;

export function makeStore(preloaded?: Partial<PersistedState>) {
  return configureStore({
    reducer: rootReducer,
    preloadedState: preloaded as RootState | undefined,
    middleware: (getDefault) => getDefault().concat(engineApi.middleware),
  });
}

export type AppStore = ReturnType<typeof makeStore>;
export type AppDispatch = AppStore["dispatch"];
