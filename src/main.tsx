import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";
import "./styles.append.css";

const root = document.getElementById("root");
if (!root) throw new Error("Elemen root REKAPKU tidak ditemukan.");

createRoot(root).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
