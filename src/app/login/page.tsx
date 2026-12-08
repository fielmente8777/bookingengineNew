import { EngineGate } from "@/components/engine/EngineGate";
import { LoginScreen } from "@/screens/account/LoginScreen";

export default function Page() {
  return (
    <EngineGate>
      <LoginScreen />
    </EngineGate>
  );
}
