import { createRoot } from "react-dom/client";
import Game from "../src/game/Game";
import "../src/game/game.css";

createRoot(document.getElementById("root")!).render(<Game />);
