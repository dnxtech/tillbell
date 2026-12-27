import { useState } from "react";
import { SimBanner } from "../SimBanner";

export interface SetupViewProps {
  hasStall: boolean;
  error?: string;
  onCreate(name: string, passphrase: string): void;
  onUnlock(passphrase: string): void;
  onRestore(name: string, code: string, passphrase: string): void;
}

export function SetupView(p: SetupViewProps) {
  const [name, setName] = useState("");
  const [passphrase, setPassphrase] = useState("");
  const [code, setCode] = useState("");
  const [restoring, setRestoring] = useState(false);
  const submit = () => {
    if (p.hasStall) p.onUnlock(passphrase);
    else if (restoring) p.onRestore(name, code, passphrase);
    else p.onCreate(name, passphrase);
  };
  return (
    <main>
      <SimBanner />
      <h1>{p.hasStall ? "Unlock your stall" : restoring ? "Restore your stall" : "Create your stall"}</h1>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        {!p.hasStall && (
          <label>
            Stall name
            <input value={name} maxLength={40} required onChange={(e) => setName(e.target.value)} />
          </label>
        )}
        {!p.hasStall && restoring && (
          <label>
            Backup code
            <input value={code} required autoComplete="off" onChange={(e) => setCode(e.target.value)} />
          </label>
        )}
        <label>
          Passphrase
          <input type="password" value={passphrase} minLength={8} required onChange={(e) => setPassphrase(e.target.value)} />
        </label>
        {p.error && <p role="alert" className="warn">{p.error}</p>}
        <button type="submit">{p.hasStall ? "Unlock" : restoring ? "Restore stall" : "Create stall"}</button>
      </form>
      {!p.hasStall && (
        <button className="quiet" onClick={() => setRestoring(!restoring)}>
          {restoring ? "Create a new stall instead" : "I have a backup code"}
        </button>
      )}
      <p className="promise">The spending keys stay on this device. Keep it away from the counter.</p>
    </main>
  );
}
