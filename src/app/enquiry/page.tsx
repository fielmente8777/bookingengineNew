import { EngineGate } from "@/components/engine/EngineGate";
import { EnquiryScreen } from "@/screens/EnquiryScreen";

export default function Page() {
  return (
    <EngineGate>
      <EnquiryScreen />
    </EngineGate>
  );
}
