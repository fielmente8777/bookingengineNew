import { EngineGate } from "@/components/engine/EngineGate";
import { RedirectScreen } from "@/screens/RedirectScreen";

export default function Page() {
  return (
    <EngineGate>
      <RedirectScreen to="/book/checkout" />
    </EngineGate>
  );
}
