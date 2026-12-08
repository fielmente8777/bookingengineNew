import { EngineGate } from "@/components/engine/EngineGate";
import { PropertyScreen } from "@/screens/PropertyScreen";

export default function Page() {
  return (
    <EngineGate>
      <PropertyScreen />
    </EngineGate>
  );
}
