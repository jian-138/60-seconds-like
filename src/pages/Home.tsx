import { CoverScreen } from "@/features/game/screens/CoverScreen";
import { LoadingScreen } from "@/features/game/screens/LoadingScreen";
import { MainGameScreen } from "@/features/game/screens/MainGameScreen";
import { useGameStore } from "@/store/useGameStore";

export default function Home() {
  const { screen } = useGameStore();

  if (screen === "cover") return <CoverScreen />;
  if (screen === "loading") return <LoadingScreen />;
  return <MainGameScreen />;
}
