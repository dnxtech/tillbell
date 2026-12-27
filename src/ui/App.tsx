import { useEffect, useState } from "react";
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
  return <TillPage code={page === "till" ? code : undefined} />;
}
