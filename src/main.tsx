import { initSdk } from "@anomaorg/anoma-app-sdk";
import { createRoot } from "react-dom/client";
import { App } from "./ui/App";
import "./ui/styles.css";

const element = document.getElementById("root");
if (!element) throw new Error("No #root element");
const root = createRoot(element);
root.render(<p>Loading…</p>);
initSdk().then(
  () => root.render(<App />),
  () => root.render(<p>This browser cannot run TillBell's cryptography.</p>),
);
