import { EngineGate } from "@/components/engine/EngineGate";
import { ProcessingScreen } from "@/screens/booking/ProcessingScreen";

export default function Page() {
  return (
    <EngineGate>
      <ProcessingScreen />
    </EngineGate>
  );
}
