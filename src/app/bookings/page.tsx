import { EngineGate } from "@/components/engine/EngineGate";
import { MyBookingsScreen } from "@/screens/account/MyBookingsScreen";

export default function Page() {
  return (
    <EngineGate>
      <MyBookingsScreen />
    </EngineGate>
  );
}
