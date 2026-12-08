import { EngineGate } from "@/components/engine/EngineGate";
import { PoliciesScreen } from "@/screens/PoliciesScreen";

export default function Page() {
  return (
    <EngineGate>
      <PoliciesScreen />
    </EngineGate>
  );
}
