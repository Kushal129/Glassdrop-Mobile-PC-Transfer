import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.tsx";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);

const splash = document.getElementById("gd-splash");
if (splash) {
  requestAnimationFrame(() => {
    window.setTimeout(() => {
      splash.classList.add("gd-hide");
      window.setTimeout(() => splash.remove(), 300);
    }, 900);
  });
}
