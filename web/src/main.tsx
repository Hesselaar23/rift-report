import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.tsx";
import { pathFromOldHash } from "./lib/route";

// Old links (#/event/x) still work: show them at their new address.
const old = pathFromOldHash(window.location.hash);
if (old) history.replaceState(null, "", old);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
