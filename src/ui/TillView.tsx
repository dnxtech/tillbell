import type { ReactNode } from "react";
import { formatUsdt } from "../core/format";
import type { Notice, Payment } from "../core/scan";
import { SimBanner } from "./SimBanner";

export interface TillViewProps {
  name: string;
  status: "idle" | "listening" | "stale";
  lastOk?: number;
  missed: boolean;
  recorded?: boolean;
  payments: (Payment & { at: number })[];
  notices: Notice[];
  onStart(): void;
  children?: ReactNode;
}

const time = (at: number) => new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

export function TillView(p: TillViewProps) {
  const [latest, ...earlier] = p.payments;
  return (
    <main className="till">
      <SimBanner />
      <h1>{p.name}</h1>
      <p className="promise">This phone holds a read-only key and no spending key.</p>
      {p.status === "idle" && <button onClick={p.onStart}>Start listening</button>}
      {p.status === "stale" && <p role="alert" className="warn">Not listening. Check the simulation node.</p>}
      {p.status === "listening" && (
        <p className="ok">
          {p.recorded ? "Playing a recording" : `Listening${p.lastOk ? `, last check ${time(p.lastOk)}` : ""}`}
        </p>
      )}
      {p.missed && <p className="warn">The till was away and may have missed payments.</p>}
      <section role="status" className="latest">
        {latest ? (
          <>
            <strong>{formatUsdt(latest.amount)} USDT received</strong>
            <span>confirmed on the simulated chain</span>
            <span>{time(latest.at)}</span>
          </>
        ) : (
          <span>No payments yet</span>
        )}
      </section>
      <ul>
        {earlier.map((x) => (
          <li key={x.txHash}>
            {time(x.at)} · {formatUsdt(x.amount)} USDT · <code>{x.txHash.slice(0, 10)}…</code>
          </li>
        ))}
      </ul>
      {p.notices.length > 0 && (
        <details>
          <summary>Ignored ({p.notices.length})</summary>
          <ul>
            {p.notices.map((n) => (
              <li key={n.txHash + n.reason}>{n.reason}</li>
            ))}
          </ul>
        </details>
      )}
      {p.children}
    </main>
  );
}
