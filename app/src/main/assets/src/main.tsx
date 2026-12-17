import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";

// без StrictMode: двойной mount = двойной join в комнату
createRoot(document.getElementById("root")!).render(<App />);
