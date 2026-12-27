import { useMemo } from "react";
import { tillKeys } from "../core/keys";
import recorded from "../demo/recorded.json";
import { recordedChain, type Recording } from "../demo/recordedChain";
import { TillView } from "./TillView";
import { useTill } from "./useTill";

const data = recorded as Recording;
const hashes = data.receipts.map((r) => r.transactionHash);

export function DemoPage() {
  const keys = useMemo(() => tillKeys(data.name, data.payAddress, data.encryptionKey), []);
  const chain = useMemo(() => recordedChain(data), []);
  const till = useTill(keys, chain, hashes, false);
  return (
    <TillView {...till} name={data.name} onStart={till.start} recorded>
      <p className="warn">
        A recording of simulated payments on a local copy of BNB Chain. Your browser opens and checks each record
        again before it speaks.
      </p>
    </TillView>
  );
}
