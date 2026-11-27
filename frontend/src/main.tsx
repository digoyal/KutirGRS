import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@parivaar/ui/table-shell.css";
import "@parivaar/ui/report-shell.css";
import "@parivaar/ui/report-table.css";
import "@parivaar/ui/multi-select-list.css";
import "./index.css";
import "./mobile.css";
import App from "./App";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
