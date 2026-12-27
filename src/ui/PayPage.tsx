import { useState } from "react";
import { parseUnits } from "viem";
import { simulatePayment } from "../sim/pay";
import { SimBanner } from "./SimBanner";
import { simUrl } from "./simNode";

export function PayPage({ payAddress }: { payAddress: string }) {
  const [amount, setAmount] = useState("1");
  const [message, setMessage] = useState<string>();
  const [busy, setBusy] = useState(false);
  const pay = async () => {
    setBusy(true);
    setMessage(undefined);
    try {
      await simulatePayment({ url: simUrl(), payAddress, amount: parseUnits(amount, 18) });
      setMessage("Sent on the simulated chain");
    } catch (e) {
      setMessage((e as Error).message);
    }
    setBusy(false);
  };
  return (
    <main>
      <SimBanner />
      <h1>Simulated customer</h1>
      <p className="warn">Never send real money to this address: this version cannot get it back.</p>
      <label>
        Amount in USDT
        <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
      </label>
      <button disabled={busy} onClick={() => void pay()}>Pay (simulated)</button>
      {message && <p role="status">{message}</p>}
    </main>
  );
}
