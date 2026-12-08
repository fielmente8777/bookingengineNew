"use client";

import { AuthScreen } from "./AuthScreen";

export { safeNext } from "./AuthScreen";

export function LoginScreen() {
  return <AuthScreen mode="login" />;
}
