import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import { initFirebaseAnalytics } from "./lib/firebase";
import "./index.css";
import "./javlin-sections.css";
import "./dashboard.css";
import "./discovery.css";

import "./experience.css";
import "./polish.css";
import "./accessibility.css";
import { installFeedback } from "./lib/feedback";
installFeedback();
initFirebaseAnalytics();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
