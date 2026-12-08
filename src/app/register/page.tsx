import { EngineGate } from "@/components/engine/EngineGate";
import { RegisterScreen } from "@/screens/account/RegisterScreen";

export default function Page() {
  return (
    <EngineGate>
      <RegisterScreen />
    </EngineGate>
  );
}
