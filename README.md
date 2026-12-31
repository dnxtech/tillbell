<!-- readme-schema: R1-web-app v1 -->
# TillBell

A spare phone at a food stall says each private AnomaPay-style payment aloud, and holds no spending key.
**Simulated payments only. No real money.**

## Demo

Video, 90 seconds: https://dnxtech.github.io/tillbell/pitch.mp4
Live app: https://dnxtech.github.io/tillbell/ (the [recorded demo](https://dnxtech.github.io/tillbell/#/demo) replays a run of the simulation)

## What it does

A stall helper who has to check a "paid" screenshot needs the account that can also empty it. TillBell puts a
read-only key on a spare phone. That phone opens each payment record to the stall, checks it and says the amount
aloud.

## Quickstart

Needs Node 22+ and Foundry (`anvil`).

```bash
npm install
```

```bash
npm run sim:start
```

```bash
npm run dev
```

Open the printed address, choose "I own a stall", pair a second tab or phone as the till, then pay it from the
"Simulated customer" page.

**With two phones** (same Wi-Fi), start the two commands as `npm run sim:start -- --lan` and `npm run dev -- --host`.
Open the owner page on this computer at `localhost`, which it needs to encrypt the stall's seed; its QR codes then
carry the computer's network address. Set the phones not to auto-lock: over plain HTTP the page cannot keep the screen
on. While these run, anyone on your network can reach the simulation.

## Built at BNB Privacy Hackathon

Track: AnomaPay. Built by one builder with AI agents, during the event (from 2026-12-25). AnomaPay's SDK and
contracts existed before. It deploys no contracts.

## How it works

`anvil` forks BNB Smart Chain, so AnomaPay's deployed protocol adapter runs locally. Its proof verifier is replaced
with one that accepts everything, because proving needs AnomaPay's service. The simulator submits a payment with an
encrypted record; the till speaks only if the record opens with the stall's key, is spendable by the stall, is
USDT, and its commitment is in the adapter's `ActionExecuted` event.

**What this does not show:** that AnomaPay's app, prover or indexer work with TillBell; that the till cannot spend
(that rule lives in the proofs, which are off); fees or waiting time.

## Tech stack

TypeScript, React, Vite, viem, `@anomaorg/anoma-app-sdk`, Foundry `anvil`.

## Run locally

As in Quickstart. `npm test` runs the tests; `npm run sim:check` checks the simulation end to end.

## Contract addresses

AnomaPay's, not ours, used on a local fork only.

| network | what | explorer |
|---|---|---|
| BNB Smart Chain (forked) | protocol adapter | https://bscscan.com/address/0x96F77C57a9fD3C3bD9fa249dEd3D81335BFD053b |

## Roadmap

Run it against AnomaPay's real service (receive, then cash-out) before any real use. Then several tills, other
tokens, other languages.

## License

MIT, see `LICENSE`.
