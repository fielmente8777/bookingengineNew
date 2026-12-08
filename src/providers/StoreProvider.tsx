"use client";

import { useEffect, useState } from "react";
import { Provider } from "react-redux";
import { makeStore } from "@/store/store";
import { loadPersisted, persistStore } from "@/store/persistence";

export default function StoreProvider({ children }: { children: React.ReactNode }) {
  // One store per tab, filled from the guest's saved progress.
  const [store] = useState(() => makeStore(loadPersisted()));
  useEffect(() => persistStore(store), [store]);
  return <Provider store={store}>{children}</Provider>;
}
