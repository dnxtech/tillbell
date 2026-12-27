import { SimBanner } from "./SimBanner";

export function LandingPage() {
  return (
    <main>
      <SimBanner />
      <h1>TillBell</h1>
      <p><strong>A spare phone at your stall says each private payment aloud. It holds no spending key.</strong></p>
      <p>
        A helper should not have to trust a customer's screenshot, or hold the account that can empty the takings.
        TillBell is built on AnomaPay's record format and its contract on BNB Chain.
      </p>
      <p><a href="#/demo">Hear the recorded demo</a></p>
      <ol>
        <li>Create a stall and write down the backup code.</li>
        <li>Scan the pairing code with the spare phone at the counter.</li>
        <li>The simulated customer pays. The till opens the record, checks it, then speaks.</li>
      </ol>
      <p><a href="#/owner">I own a stall</a></p>
      <p><a href="#/till">This is the till</a></p>
      <h2>What this is not</h2>
      <ul>
        <li>Not for real money: there is no way to take money out of a stall.</li>
        <li>The payments run on a local copy of BNB Chain where proofs are switched off.</li>
        <li>Anyone who has the pairing code can see the stall's incoming payments.</li>
        <li>This is hackathon software, not audited.</li>
      </ul>
    </main>
  );
}
