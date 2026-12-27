# TillBell design

**Status:** written 2026-12-26, awaiting the builder's approval. Every choice made without asking is in §11.
**Source:** `docs/idea-forge/2026-12-26-tillbell-brief.md`
**Platform:** BNB Smart Chain **mainnet** (chain 56). AnomaPay has no BNB testnet.
**Runtime:** a static web app (TypeScript, React 19, Vite 8), no server of our own. Node 22+ for tests and scripts.
**Deadline:** 2027-01-15 23:59 UTC. Track: AnomaPay.

## 1. What it is and who it is for

A food-stall owner leaves a helper at the counter. The helper needs to know a customer really paid, and must not be able
to take the money. A spare phone runs TillBell's **till** page: it says each private AnomaPay payment aloud after
checking it on BNB Chain. The till holds a key that can read the stall's incoming payments and nothing that can spend
them. The owner's phone runs the **owner** page: it creates the stall, pairs the till and cashes out.

## 2. What was checked, and what was not

Checked on 2026-12-26, read-only, with no key and no transaction of ours:

| Fact | How |
|---|---|
| The adapter emits each payment's encrypted record on-chain as `ResourcePayload(tag, index, blob)` | Read the receipt of a real AnomaPay claim another entrant published (`0x303a66f7…488b16`, block 140141845) |
| The blob is exactly the ciphertext layout the SDK's decoder reads | 281-byte ciphertext, 12-byte nonce, 33-byte sender key; the 265-byte plaintext equals the size of the decoder's record type |
| The blob's `tag` is the commitment listed in the same receipt's `ActionExecuted`, with the transfer logic key | Same receipt |
| That private transfer shows no token movement, amount or Pay Address | Same receipt: five adapter events, no ERC-20 `Transfer` |
| A spent note can be told apart with `isNullifierContained(bytes32)` on the adapter | `eth_call` returned true for that receipt's nullifier, false for a made-up one |
| Public RPCs allow browser calls; `bsc-rpc.publicnode.com` serves recent `eth_getLogs` | Tested: 10,000 blocks (about 75 minutes) back works, 12,000 is refused |
| AnomaPay's backend and indexer allow browser calls from any origin | CORS preflight |
| Backend routes, request body, result shape and fee rule | Read in the official app's public script at `anomapay.app` |
| `https://anomapay.app/send?address=<Pay Address>` pre-fills the official app's send page | Same script |

**Not checked. The real payment check (§9) exists to settle these:**

1. A record from a real payment to an SDK-made Pay Address actually decrypts with our key.
2. `resource.commitment().toHex()` equals the on-chain tag byte for byte.
3. The official app accepts our Pay Address and the send link.
4. Our cash-out request is accepted by the backend; the fee and the waiting time.
5. A spend attempt with only the till's keys fails.
6. Nothing here has been compiled or run against the SDK. The interfaces were read from its published type files and script.

## 3. Approaches considered

| | A. Till reads the chain (**chosen**) | B. Till reads AnomaPay's indexer (the brief's sketch) | C. Our own server watches |
|---|---|---|---|
| Keys on the stall phone | encryption key only | encryption and discovery keys | none, or all on the server |
| Third party given a key for the till | none | indexer gets the discovery secret | our server |
| Depends on | two public RPCs | undocumented indexer API, then RPC | hosting and uptime |
| Cost | tries to open every payment record on the chain (low volume today) | cheap | a server to run and trust |
| Weak point | public RPCs keep about 75 minutes of logs | indexer outage silences the till | custody and privacy story gets worse |

A holds fewer secrets and has fewer parties, and every announcement starts from the chain itself. The brief listed it as
an untested fallback; the receipt in §2 shows the data is there. B stays the fallback if the payment check shows the
on-chain record does not open (§9.3, F2).

## 4. Design

### 4.1 Parts

| Part | Does | Depends on |
|---|---|---|
| `src/chain` | pinned contract constants; JSON-RPC client with fallback | public RPCs |
| `src/core` | stall keys, pairing code, open and check a record, scan logs, format amounts | SDK crypto, `src/chain` |
| `src/anomapay` | small clients for AnomaPay's backend and indexer (the SDK ships none) | those services |
| `src/till` + till page | poll, speak, keep the screen awake | `src/core` |
| `src/owner` + owner page | encrypted seed, pairing QR, balance, cash out | `src/core`, `src/anomapay` |
| `src/demo` + demo page | published demo view key, replay of real payments by transaction hash | `src/core` |
| `scripts/spike` | the real payment check | `src/core`, `src/owner` |

### 4.2 Keys and pairing

- The stall is one AnomaPay account derived from a random 32-byte seed
  (`createUserKeyringFromIkm(seed, "tillbell:stall:v1")`).
- **Owner phone:** the seed, encrypted with a passphrase (PBKDF2-SHA-256, 600,000 rounds, AES-256-GCM) in local storage,
  and shown once as a backup code.
- **Till phone:** the Pay Address (public keys) and the **encryption private key**. Not the authority key (needed to
  spend), not the nullifier key, not the discovery key.
- **Pairing:** a QR with `https://<site>/#/till/<code>`; `code` is base64url JSON `{v:1,n,p,e}`. It sits after `#`, so it
  is never sent to the host.
- Anyone who has the pairing code can read this stall's incoming payments, past and future. There is no revoke: the
  remedy is a new stall account.

### 4.3 What the till checks before it speaks

For each `ResourcePayload` log emitted by the adapter address:

1. Try to open the blob with the stall's encryption key. If it does not open, it is someone else's: say nothing.
2. The record is not ephemeral.
3. Its logic reference is the pinned transfer logic key.
4. Its value reference equals the hash of **this stall's** authority and encryption public keys, and its nullifier key
   commitment is this stall's. Without this a payer could send a record the stall can read but only the payer can spend.
5. Its quantity is above zero.
6. Its recomputed commitment equals the log's tag.
7. A second, independently run RPC returns a successful receipt for that transaction in which the same adapter log
   exists and an adapter `ActionExecuted` lists the commitment with the transfer logic key.
8. The commitment has not been announced before.
9. Its label reference equals the hash of the pinned forwarder and USDT. Any other token is shown as
   "Payment in another token, not counted" and is not spoken as paid.

Records of one transaction are added together into one announcement. A record that opens but fails a check is listed
under "Ignored" with the reason, so a look-alike is visible and silent.

### 4.4 Listening

The till asks `eth_blockNumber`, then `eth_getLogs` for the adapter and the payload topic from the last block it has read,
every 3 seconds. It waits 3 confirmations. The log RPC list is `bsc-rpc.publicnode.com` (ranges up to 5,000 blocks), then
`1rpc.io/bnb` (50 blocks). The receipt RPC is `bsc-dataseed.bnbchain.org`. The last read block is stored; after a pause
longer than about 70 minutes the till says it may have missed payments and tells the helper to check the owner's balance.

The page needs one tap ("Start listening") so the browser allows speech; it then speaks "Listening", holds a screen wake
lock where the browser supports one, and shows the time of its last successful check. If checks fail for 30 seconds it
shows and speaks "Not listening". A silent till must never look like a working one.

### 4.5 Owner: cash out

1. Fetch `GET /configuration/all`; stop if the adapter, forwarder, USDT or transfer key differ from the pinned values.
2. Register the stall's discovery key with the indexer if it is unknown, then fetch its records. **This is the one place a
   third party is given a key**, the same registration the official app makes for any user.
3. Keep the records that pass checks 2 to 6 and the USDT label, and whose nullifier is not yet on-chain.
4. Take at most 8 notes, largest first (each adds about 20 seconds of proving). Say how many remain.
5. Ask for the fee: `max(baseFee, percentageFee)`, repeated until the built amount covers it within 5%.
6. Send the whole selected total minus the fee to one destination, plus the fee to AnomaPay's fee keys, so nothing returns
   to the stall as change that the till could mistake for a sale.
7. The destination is a Pay Address (stays private, the default) or an EVM address (amount and address become public; the
   page says so).
8. `POST /transactions/bsc`, then poll `GET /transactions/{requestId}` until `completed` or `failed`.

### 4.6 Demo stall

A second account whose encryption key is committed to the repository on purpose. The demo page opens a till with it,
replays the real payments the builder made during the build (a committed list of transaction hashes, each re-checked live
with checks 1 to 9 and linked to BscScan) and then listens live, so anyone with AnomaPay can pay it and hear it. The page
states that everything sent to it is public to every visitor. Its authority key is never committed.

### 4.7 Errors

| Case | What the user sees |
|---|---|
| All log RPCs fail | "Not listening" after 30 s; retries continue |
| Second RPC has no receipt yet | retried on the next poll; not announced |
| AnomaPay config differs from the pinned values | banner: "AnomaPay changed. This till needs an update." |
| Backend returns HTTP 451 | "AnomaPay is not available from this network" |
| Indexer returns 401 or 404 for the key | register, retry once |
| Cash-out `failed` | the backend's message; nothing marked as moved |
| Fee above half of the selected total | refuse, show both figures |

## 5. Who learns what

| Who | Learns |
|---|---|
| Public chain | that AnomaPay settled a private transfer; no amount or Pay Address |
| Till phone and anyone with its code | every incoming amount and time; no sender |
| Public RPCs | that some client polls the adapter's logs, and its IP address; which receipts it asks for |
| AnomaPay prover (payer's payment, owner's cash-out) | the plain details of those transactions |
| AnomaPay indexer | after the first cash-out, the stall's discovery key |

"Cannot spend" rests on AnomaPay's design (spending needs the authority signature and the nullifier key) until the
payment check demonstrates it. Funds stay in AnomaPay's contracts; TillBell deploys none. We have not audited them.

## 6. Testing

- Core and owner logic: Vitest in Node, with records built and encrypted by the SDK's own primitives, so every check in
  §4.3 has a passing and a failing case without a network.
- RPC, backend and indexer: a fake `fetch`.
- UI: render tests for the till and owner states; `tsc` and a production build as gates.
- The chain and AnomaPay themselves: the payment check in §9, run by the builder.

## 7. Demo (the 15-second money shot)

Stall phone: "Listening with a read-only key. This phone cannot spend." A customer scans the counter QR, sends 1 USDT from
the AnomaPay app; the proving wait is cut and labelled. The phone says "1 USDT received" and shows "found on BNB Chain".
Beside it, BscScan shows the transaction with no amount and no address of buyer or stall.

## 8. Out of scope

The customer's paying flow, orders and inventory, hardware speakers, refunds, partial cash-outs, spending from the till,
accounting, several stalls per phone, spend alerts, tokens other than USDT, languages other than English, our own
contracts, instant confirmation.

## 9. The real payment check (first plan task, `2026-12-26-payment-check.md`)

Nothing else is built until it passes. It moves real money, so the builder runs every money step.

### 9.1 What the builder must provide

- A **new** wallet on BNB Smart Chain mainnet (chain 56), used for nothing else. Not the shared testnet wallet.
- In it: **5 USDT** (BEP-20 `0x55d398326f99059ff775485246999027b3197955`) and **0.002 BNB** for the token approval.
  3 USDT is enough for the check alone; the rest is for rehearsals, filming and the demo stall.
- A yes to registering the test stall's discovery key with AnomaPay's indexer (cash-out only).
- About 45 minutes, on a network AnomaPay serves.

### 9.2 Steps and amounts

| # | Who | Step | Money |
|---|---|---|---|
| 1 | builder | `npm run spike:keys` makes the test stall and prints its Pay Address and send link | none |
| 2 | builder | At `anomapay.app`, sign up and deposit **3 USDT** | 3 USDT into the builder's own AnomaPay balance; a little BNB gas |
| 3 | builder | `npm run spike:watch` in one terminal | none |
| 4 | builder | In the app, open the send link and send **1 USDT** to the stall; note the fee shown and the time | 1 USDT plus AnomaPay's fee |
| 5 | script | finds the record, prints each check of §4.3, writes `docs/evidence/payment-check.json` | none |
| 6 | builder | `npm run spike:spend-with-till-keys` must end in refusal | none expected |
| 7 | builder | `npm run spike:cashout -- <builder's own wallet address>`, read the fee, type `yes` | the 1 USDT minus the fee returns to the wallet |
| 8 | builder | open the payment transaction on BscScan and record what it shows | none |

A fee estimate on a payment of this size is unknown; another entrant reported about 0.013 USDT on 0.9 USDT. If the fee
asked at step 7 is above 0.5 USDT, do not type `yes`; send a second 1 USDT first.

**Money at risk:** if our cash-out turns out not to work, the 1 USDT sent to the stall stays there until it is fixed. The
seed is kept, so it is not lost. The rest stays spendable in the builder's AnomaPay account.

### 9.3 If the check fails

| | Failure | What happens to the design |
|---|---|---|
| F1 | The app will not pay our Pay Address, deposits are paused, or the network is refused | If it is our address format, compare with an address the app shows and fix it. If AnomaPay is closed to the builder and still closed on **2027-01-03**, TillBell cannot be shown; stop and go back to the idea list. |
| F2 | The record does not open from the chain | Switch the payment source to the indexer (approach B): the pairing code then also carries the discovery key and the indexer gets it. Run `spike:watch -- --indexer`. The till's other checks stay. |
| F3 | It opens but the commitment or a reference does not match | Fix the encoding and rerun. If the commitment cannot be tied to the on-chain event, TillBell may not say "found on BNB Chain"; stop and report. |
| F4 | Cash-out is refused | Receiving still works, but real stall money must not go in. Debug against the official app's requests until **2027-01-05**; if it still fails, stop. |
| F5 | A spend with only the till's keys is accepted | The core claim is false. Stop. |
| F6 | Proving takes more than 3 minutes | The design holds; the pitch drops the counter-queue use and says so. |

## 10. Submission

Codebase (public repository), app website (static host), X post, video pitch of 2 to 3 minutes. Publishing each of these
is the builder's step. Draft answers: `docs/gates/submission-draft.md`.

## 11. Design decisions

| Question | Answer | Source | Open? |
|---|---|---|---|
| How does the till find payments? | From chain logs; no indexer | derived; brief listed it as a fallback | **Open** |
| Which keys go on the till? | Encryption key and public keys only | derived: less than the brief's two keys | follows the above |
| Which token? | USDT only; others shown, not counted | brief (1 USDT demo) | **Open** |
| Where can cash-out go? | A Pay Address (default) or an EVM address | derived; brief says "cash out everything" | **Open** |
| "Everything" with many payments? | 8 notes a run, repeat until empty | derived from proving time | **Open** |
| Seed or passkey for the stall? | Random seed, passphrase, backup code | derived: passkey support varies | **Open** |
| Framework and host? | React and Vite, static host (GitHub Pages by default) | brief: free static hosting | **Open** (host) |
| Speech language? | English | brief | **Open** |
| Licence? | MIT | derived | **Open** |
| Build the offline parts before the money arrives? | No: the check is first | session task | **Open** |
