import { EngineGate } from "@/components/engine/EngineGate";
import { AddonsScreen } from "@/screens/booking/AddonsScreen";

export default function Page() {
  return (
    <EngineGate>
      <AddonsScreen />
    </EngineGate>
  );
}
