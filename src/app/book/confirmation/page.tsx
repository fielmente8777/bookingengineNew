import { EngineGate } from "@/components/engine/EngineGate";
import { ConfirmationScreen } from "@/screens/booking/ConfirmationScreen";

export default function Page() {
  return (
    <EngineGate>
      <ConfirmationScreen />
    </EngineGate>
  );
}
