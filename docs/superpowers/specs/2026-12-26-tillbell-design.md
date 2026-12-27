# TillBell design

**Status:** revised 2026-12-27 to the free version (no real money), approved by the builder ("Resume the build"). Choices made
without asking are in §11.
**Source:** `docs/idea-forge/2026-12-26-tillbell-brief.md`
**Platform:** a **local copy (fork) of BNB Smart Chain** with **simulated payments**. Nothing is sent to a live chain.
**Runtime:** a static web app (TypeScript, React 19, Vite 8) and `anvil` from Foundry. Node 22+. No server of our own.
**Deadline:** 2027-01-15 23:59 UTC. Track: AnomaPay.

## 1. What it is and who it is for

A food-stall owner leaves a helper at the counter. The helper needs to know a customer really paid, and must not be able
to take the money. A spare phone runs TillBell's **till** page: it says each private AnomaPay payment aloud after
checking its record. The till holds a key that can read the stall's incoming payments and nothing that can spend them.

This build shows that on a simulation. It is not ready for real money, and every screen says so.

## 2. What was checked (2026-12-27)

### 2.1 No free live service

| Claim | Source |
|---|---|
| AnomaPay's live service lists Ethereum, Base, Arbitrum, BNB Smart Chain and Monad mainnets, no testnet | `GET https://pay.v2.prod.heliax.app/configuration/all` |
| No deployment on BNB testnet (chain 97), production or staging | `crates/bindings/deployments.json` in `github.com/anoma/pa-evm` and `anoma/anomapay-erc20-forwarder` |
| Test ("staging") contracts exist on Ethereum Sepolia and Base Sepolia | same files |
| Using AnomaPay's backend, indexer or prover takes endpoints or credentials from Heliax | `https://docs.anoma.net/build-simple-app` ("contact Heliax for credentials"); `pa-evm` `crates/integration-test/src/envs/e2e/config.rs` (`QUEUE_AUTH_TOKEN`) |
| The AnomaPay track names no network, no deployment and no "What to submit" list | `https://www.hackquest.io/hackathons/BNB-Privacy-Hackathon`, "Prizes & Judging" |
| Every entry needs codebase, app website, X post, video; the event asks for "an end-to-end entry that demonstrates the privacy benefit" on BNB Chain | same page, "Overview" |

So a simulated entry breaks no written rule. Whether judges count it as strong "AnomaPay use" is unknown.

### 2.2 The simulation works

Run on 2026-12-27 with `anvil` 1.11.0 forking `bsc-rpc.publicnode.com`:

- The live protocol adapter (`0x96F77C57…053b`, version 2.0.2) checks all proofs with one call to a RISC Zero verifier
  router (`0x7C1B7b8f…39C7`). Replacing that router's code **on the fork** with one byte (`STOP`) accepts any proof.
- A hand-built `execute` call then succeeded against the real adapter code (status success, about 172,000 gas).
- TillBell's own `createChain` read the `ResourcePayload` log, and `checkRecord` returned a 1 USDT payment to the stall.
  The commitment was in `ActionExecuted` and the nullifier read as spent.
- A second run about five minutes later on the same node also succeeded. Longer runs are not tested.

### 2.3 Not shown by a simulation

1. That AnomaPay's prover, app or indexer work with TillBell's Pay Address.
2. That a real record decrypts and matches: our records come from the SDK's primitives, not from AnomaPay's circuit.
3. **That the till cannot spend.** Spending rules are enforced by the proofs, which the simulation switches off: on the
   fork anyone can create or spend anything. The claim rests on AnomaPay's design and is shown only as: the till's
   pairing code contains no spending key.
4. Fees, waiting time, cash-out.

## 3. Approaches considered

| | Approach | Result |
|---|---|---|
| A | Real payments on BNB mainnet | rejected by the builder: costs money |
| B | AnomaPay's staging contracts on Sepolia with its prover | needs credentials from the team, and is not BNB Chain |
| C | **Local fork of BNB Chain, proofs switched off (chosen)** | free, no account, the real adapter code and events |
| D | Our own copy of the contracts on BNB testnet, proofs switched off | free but needs a funded testnet key and a deploy; not AnomaPay's deployment |
| E | A recording played in the browser | used as well, for the public website only |

## 4. Design

### 4.1 Parts

| Part | Does |
|---|---|
| `src/chain` | pinned contract addresses; JSON-RPC reader that can point at any RPC |
| `src/core` | stall keys, pairing code, open and check a record, scan logs, format amounts |
| `src/sim` | build an encrypted record, submit a simulated payment to an `anvil` node, switch proofs off on it |
| `scripts/sim` | start the fork, check it end to end, make the website's recording |
| `src/till` + till page | poll, speak, keep the screen awake |
| `src/owner` + owner page | encrypted seed, pairing QR, the counter QR that opens the pay page |
| pay page | the "simulated customer": enter an amount, pay |
| `src/demo` + demo page | replay a recorded simulation through the same checks, for the public website |

No AnomaPay backend or indexer client, and no cash-out.

### 4.2 Keys and pairing

- The stall is one AnomaPay account derived from a random 32-byte seed
  (`createUserKeyringFromIkm(seed, "tillbell:stall:v1")`).
- **Owner device:** the seed, encrypted with a passphrase (PBKDF2-SHA-256, 600,000 rounds, AES-256-GCM).
- **Till phone:** the Pay Address and the **encryption private key**. Not the authority, nullifier or discovery key.
- **Pairing:** a QR with `#/till/<code>`; `code` is base64url JSON `{v:1,n,p,e}`, after `#`, so never sent to a host.
- Anyone who has the code can read the stall's incoming records. There is no revoke.

### 4.3 What the till checks before it speaks

For each `ResourcePayload` log from the adapter address: (1) it opens with the stall's encryption key; (2) not
ephemeral; (3) transfer logic key; (4) value reference and nullifier commitment are this stall's; (5) quantity above
zero; (6) recomputed commitment equals the log's tag; (7) the transaction's receipt succeeded and its `ActionExecuted`
lists the commitment with the transfer logic; (8) not announced before; (9) the token is USDT. Records of one
transaction are added. A record that opens but fails a check is listed under "Ignored".

On a fork, check 7 asks the same node as the log, so it is not an independent second source.

### 4.4 Listening

Poll `eth_blockNumber` and `eth_getLogs` every 3 seconds, 3 confirmations. On the fork `anvil` mines a block only when
a transaction arrives, so the node is started with a block every second. One tap starts speech and a wake lock (where the
browser allows it). After 30 seconds of failed checks the till says "Not listening".

### 4.5 The simulation

- `npm run sim:start` starts `anvil` as a fork of BNB Smart Chain on port 8545 and replaces the verifier router's code.
  `-- --lan` also listens on the local network so two phones can join.
- A simulated payment builds one consumed resource (random nullifier) and one created resource for the stall, encrypts
  the record to the stall's key, signs the balance proof with a throwaway scalar, and sends `execute` from an account the
  node itself holds. **No wallet key is in the code.** The website's recording carries the read key of a throwaway
  simulated stall, on purpose.
- The simulator refuses any node whose `web3_clientVersion` does not start with `anvil`.
- The fork reads public state from a public RPC. If it starts failing after a long run, restart it.
- The till and pay pages reach the node at `http://<page host>:8545`.

### 4.6 Honest labels

- Every page shows "Simulated payments. No real money."
- No link to `anomapay.app/send` anywhere, and no QR that opens a real wallet: real money sent to a stall could not be
  taken out again.
- No "found on BNB Chain" and no explorer link: the till says "confirmed on the simulated chain".

## 5. Who learns what

In the simulation everything stays on the builder's machines; the public RPC sees only which state the fork reads.
On the real network AnomaPay's privacy rules would apply (no amount or address public; the prover sees plain details);
this build does not demonstrate them.

## 6. Testing

- Core: Vitest in Node; records built with the SDK, every check of §4.3 with a passing and a failing case.
- Simulator: unit tests with a fake `fetch`; `npm run sim:check` runs a real fork and needs network access.
- UI: render tests; `tsc` and a production build.

## 7. Demo

Laptop: the node and the app. Phone 1, the till: "This phone holds a read-only key." Phone 2, the simulated customer,
scans the counter QR, enters 1 USDT, taps "Pay (simulated)". Phone 1 says "1 U S D T received". The banner "Simulated
payments. No real money" stays in frame, and the narration says the proofs are switched off.

## 8. Out of scope

Real payments, cash-out, AnomaPay's backend and indexer, orders and inventory, refunds, several stalls per phone, tokens
other than USDT, languages other than English, our own contracts.

## 9. If real money is ever available

The earlier plan (a 1 USDT payment from the official app, matched and withdrawn) is in git history at commit `f0ab2c9`
(`docs/superpowers/plans/2026-12-26-payment-check.md`). It would have to pass before TillBell is used with real money.

## 10. Submission

Public repository, static website (the recorded demo), X post, video of 2 to 3 minutes showing the live fork. Each
publishing step is the builder's. Draft answers: `docs/gates/submission-draft.md`.

## 11. Design decisions

| Question | Answer | Open? |
|---|---|---|
| Free route | local fork of BNB Chain, proofs off; recording for the website | **Open** |
| Ask AnomaPay's team for Sepolia access as an extra | no, unless the builder asks them | **Open** |
| Cash-out | dropped: it cannot be checked without the service | **Open** |
| Which token | USDT only | **Open** |
| Stall secret | random seed, passphrase, backup code | **Open** |
| Framework and host | React and Vite, GitHub Pages | **Open** (host) |
| Speech language | English | **Open** |
| Licence | MIT | **Open** |
