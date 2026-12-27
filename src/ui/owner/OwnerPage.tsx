import type { UserKeyring } from "@anomaorg/anoma-app-sdk";
import { useState } from "react";
import { pairingCode, payAddressOf, stallKeyring } from "../../core/keys";
import { backupCode, seal, seedFromBackupCode, unseal, type Sealed } from "../../owner/vault";
import { phoneSite } from "../simNode";
import { SetupView } from "./SetupView";
import { StallView } from "./StallView";

const STORED = "tillbell.owner";
interface Stored { name: string; sealed: Sealed }

const load = (): Stored | undefined => {
  const raw = localStorage.getItem(STORED);
  return raw ? (JSON.parse(raw) as Stored) : undefined;
};

export function OwnerPage() {
  const [stall, setStall] = useState<{ name: string; keyring: UserKeyring; backup?: string }>();
  const [error, setError] = useState<string>();
  const stored = load();

  const run = (task: () => Promise<void>) => {
    setError(undefined);
    task().catch((e: Error) => setError(e.message));
  };
  const open = async (name: string, seed: Uint8Array<ArrayBuffer>, passphrase: string, showBackup: boolean) => {
    localStorage.setItem(STORED, JSON.stringify({ name, sealed: await seal(seed, passphrase) }));
    setStall({ name, keyring: stallKeyring(seed), backup: showBackup ? backupCode(seed) : undefined });
  };

  if (!stall) {
    return (
      <SetupView
        hasStall={stored !== undefined}
        error={error}
        onCreate={(name, passphrase) => run(() => open(name, crypto.getRandomValues(new Uint8Array(32)), passphrase, true))}
        onRestore={(name, code, passphrase) => run(async () => open(name, seedFromBackupCode(code), passphrase, false))}
        onUnlock={(passphrase) =>
          run(async () => {
            if (!stored) return;
            setStall({ name: stored.name, keyring: stallKeyring(await unseal(stored.sealed, passphrase)) });
          })
        }
      />
    );
  }

  const site = phoneSite(`${location.origin}${location.pathname}`, import.meta.env.VITE_LAN_IP ?? "");
  return (
    <StallView
      name={stall.name}
      payUrl={`${site}#/pay/${payAddressOf(stall.keyring)}`}
      pairingUrl={`${site}#/till/${pairingCode(stall.keyring, stall.name)}`}
      backup={stall.backup}
      onBackupSaved={() => setStall({ name: stall.name, keyring: stall.keyring })}
    />
  );
}
