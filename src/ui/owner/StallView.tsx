import { useState } from "react";
import { Qr } from "../Qr";
import { SimBanner } from "../SimBanner";

export function StallView(p: {
  name: string;
  payUrl: string;
  pairingUrl: string;
  backup?: string;
  onBackupSaved(): void;
}) {
  const [pairing, setPairing] = useState(false);
  if (p.backup) {
    return (
      <main>
        <SimBanner />
        <h1>Write down your backup code</h1>
        <p><code>{p.backup}</code></p>
        <p className="warn">This code restores the stall. Keep it private. It is shown only once.</p>
        <button onClick={p.onBackupSaved}>I have written it down</button>
      </main>
    );
  }
  return (
    <main>
      <SimBanner />
      <h1>{p.name}</h1>
      <Qr text={p.payUrl} label="Simulated customer: scan to pay" />
      <button onClick={() => setPairing(!pairing)}>{pairing ? "Hide pairing code" : "Pair a till"}</button>
      {pairing && (
        <>
          <p className="warn">Whoever scans this can see every payment to the stall, but holds no spending key. Show it to the till phone only.</p>
          <Qr text={p.pairingUrl} label="Scan with the till phone" />
        </>
      )}
    </main>
  );
}
