import { useEffect, useMemo } from "react";
import { createChain, simRpcs } from "../chain/rpc";
import { readPairingCode, type TillKeys } from "../core/keys";
import { Qr } from "./Qr";
import { SimBanner } from "./SimBanner";
import { simUrl } from "./simNode";
import { TillView } from "./TillView";
import { useTill } from "./useTill";

const STORED = "tillbell.till";

function loadTill(code: string | undefined): { keys?: TillKeys; error?: string } {
  const value = code || localStorage.getItem(STORED);
  if (!value) return {};
  try {
    const keys = readPairingCode(value);
    localStorage.setItem(STORED, value);
    return { keys };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

export function TillPage({ code }: { code?: string }) {
  const { keys, error } = useMemo(() => loadTill(code), [code]);
  const chain = useMemo(() => createChain((i, o) => fetch(i, o), simRpcs(simUrl())), []);
  const till = useTill(keys, chain);
  // Take the key out of the address bar once it is stored.
  useEffect(() => {
    if (code && keys) history.replaceState(null, "", "#/till");
  }, [code, keys]);

  if (!keys) {
    return (
      <main>
        <SimBanner />
        <h1>Pair this till</h1>
        <p>{error ?? "On the owner's device, choose \"Pair a till\" and scan the code with this phone's camera."}</p>
      </main>
    );
  }
  return (
    <TillView {...till} name={keys.name} onStart={till.start}>
      <Qr text={`${location.origin}${location.pathname}#/pay/${keys.payAddress}`} label="Simulated customer: scan to pay" />
      <button
        className="quiet"
        onClick={() => {
          localStorage.removeItem(STORED);
          location.reload();
        }}
      >
        Unpair this till
      </button>
    </TillView>
  );
}
