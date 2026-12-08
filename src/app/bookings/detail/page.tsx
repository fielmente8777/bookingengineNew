import { EngineGate } from "@/components/engine/EngineGate";
import { BookingDetailScreen } from "@/screens/account/BookingDetailScreen";

export default function Page() {
  return (
    <EngineGate>
      <BookingDetailScreen />
    </EngineGate>
  );
}
