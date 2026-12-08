import { EngineGate } from "@/components/engine/EngineGate";
import { CancelBookingScreen } from "@/screens/account/CancelBookingScreen";

export default function Page() {
  return (
    <EngineGate>
      <CancelBookingScreen />
    </EngineGate>
  );
}
