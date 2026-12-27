import { useEffect, useState } from "react";
import { DemoPage } from "./DemoPage";
import { LandingPage } from "./LandingPage";
import { OwnerPage } from "./owner/OwnerPage";
import { PayPage } from "./PayPage";
import { TillPage } from "./TillPage";

function useHash(): string {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const update = () => setHash(location.hash);
    addEventListener("hashchange", update);
    return () => removeEventListener("hashchange", update);
  }, []);
  return hash;
}

export function App() {
  const [, page, code] = useHash().split("/");
  if (page === "owner") return <OwnerPage />;
  if (page === "demo") return <DemoPage />;
  if (page === "pay") return <PayPage payAddress={code ?? ""} />;
  if (page === "till") return <TillPage code={code} />;
  return <LandingPage />;
}
