import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import { initFirebaseAnalytics } from "./lib/firebase";
import "@fontsource/fira-sans/latin-400.css";
import "@fontsource/fira-sans/latin-500.css";
import "@fontsource/fira-sans/latin-600.css";
import "@fontsource/fira-sans/latin-700.css";
import "@fontsource/fira-sans/latin-800.css";
import "@fontsource/fira-mono/latin-500.css";
import "./index.css";
import "./javlin-sections.css";
import "./dashboard.css";
import "./discovery.css";

import "./experience.css";
import "./polish.css";
import "./accessibility.css";
import "./refinements.css";
import "./journey.css";
import "./tools.css";
import { installFeedback } from "./lib/feedback";
import {installControlHints} from "./lib/controlHints";
const removeHints=installControlHints();
if (import.meta.hot) import.meta.hot.dispose(removeHints);
installFeedback();
initFirebaseAnalytics();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
