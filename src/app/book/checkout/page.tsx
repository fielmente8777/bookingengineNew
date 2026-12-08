import { EngineGate } from "@/components/engine/EngineGate";
import { CheckoutScreen } from "@/screens/booking/CheckoutScreen";

export default function Page() {
  return (
    <EngineGate>
      <CheckoutScreen />
    </EngineGate>
  );
}
