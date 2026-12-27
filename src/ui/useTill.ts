import { useCallback, useEffect, useRef, useState } from "react";
import type { Chain } from "../chain/rpc";
import { speechFor } from "../core/format";
import type { TillKeys } from "../core/keys";
import { inspectTransaction, type Notice, type Payment } from "../core/scan";
import { createListener, localTillStore, memoryStore } from "../till/listener";
import { browserSpeaker, keepAwake } from "../till/speaker";

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export interface TillState {
  status: "idle" | "listening" | "stale";
  lastOk?: number;
  missed: boolean;
  payments: (Payment & { at: number })[];
  notices: Notice[];
  start(): void;
}

/** `replay` lists transactions to check and announce first; `live` false stops there (the recorded demo). */
export function useTill(
  keys: TillKeys | undefined,
  chain: Chain,
  replay: readonly string[] = [],
  live = true,
): TillState {
  const [state, setState] = useState<Omit<TillState, "start">>({
    status: "idle", missed: false, payments: [], notices: [],
  });
  const stop = useRef<() => void>(() => {});
  useEffect(() => () => stop.current(), []);

  const start = useCallback(() => {
    if (!keys) return;
    stop.current();
    let running = true;
    let stale = false;
    const say = browserSpeaker();
    say("Listening"); // spoken inside the tap, so the browser allows later speech
    const lock = keepAwake();
    stop.current = () => {
      running = false;
      void lock.then((release) => release());
    };
    setState((s) => ({ ...s, status: "listening" }));

    const onPayment = (p: Payment) => {
      setState((s) => ({ ...s, payments: [{ ...p, at: Date.now() }, ...s.payments].slice(0, 50) }));
      say(speechFor(p.amount));
    };
    const onNotice = (n: Notice) => setState((s) => ({ ...s, notices: [...s.notices, n].slice(-20) }));
    const listener = createListener({
      chain,
      keys,
      store: live ? localTillStore(keys.payAddress) : memoryStore(),
      onPayment,
      onNotice,
      onStatus: ({ status, lastOk, missed }) => {
        if (status === "stale" && !stale) say("Not listening");
        stale = status === "stale";
        setState((s) => ({ ...s, status, lastOk, missed }));
      },
    });

    void (async () => {
      const replayed = new Set<string>();
      for (const txHash of replay) {
        if (!running) return;
        const result = await inspectTransaction(chain, keys, txHash, replayed);
        result.payments.forEach(onPayment);
        result.notices.forEach(onNotice);
        await pause(3000);
      }
      while (live && running) {
        await listener.tick();
        await pause(3000);
      }
    })();
  }, [keys, chain, replay, live]);

  return { ...state, start };
}
