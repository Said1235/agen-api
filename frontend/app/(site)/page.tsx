import Link from "next/link";
import { ArchitectureDiagram } from "@/components/ArchitectureDiagram";
import { Code } from "@/components/docs/Code";
import { Container, Section, ctaPrimary, ctaSecondary } from "@/components/Page";
import { USE_CASES } from "@/lib/docs/usecases";
import { example } from "@/lib/docs/examples";

const HERO_REQUEST = `POST /api/v1/transactions/prepare
{
  "method": "submit_delivery",
  "sender": "0x3f9a…8f0a",
  "params": {
    "commitmentId": "9c1e…7a30",
    "content": "1. Key leak. 2. No rate limits.",
    "evidence": [{ "id": "E1", "kind": "TEXT", "content": "Scan excerpt" }]
  }
}`;
const HERO_RESPONSE = `{
  "success": true,
  "data": {
    "functionName": "submit_delivery",
    "args": ["9c1e…7a30", "1. Key leak. …", "[{\\"id\\":\\"E1\\", …}]"],
    "signer": { "required": "executor" },
    "requiredStatus": "ACCEPTED",
    "idempotencyKey": "5f2c…"
  }
}`;

const STEPS: [string, string, string][] = [
  ["Create", "create_commitment", "The requester writes the criteria. The API derives the id and checks every limit in bytes."],
  ["Accept", "accept_commitment", "Only the executor can accept or decline. The API refuses any other sender before you sign."],
  ["Deliver", "submit_delivery", "One delivery with evidence. Only hashes are stored on-chain, so keep the originals."],
  ["Challenge", "create_challenge", "Only the requester, naming the criteria in dispute. Or close without adjudication."],
  ["Adjudicate", "adjudicate", "Anyone relays the original material. Validators evaluate every criterion by consensus."],
];

const FEATURES: [string, string][] = [
  ["REST API", "Versioned under /api/v1 with one JSON envelope, stable error codes and an OpenAPI 3.1 specification you can generate clients from."],
  ["GenLayer integration", "Built on genlayer-js 2.0.0 against Studionet (chain 61999). Limits come live from the contract, and the deployed schema and source can be verified."],
  ["Non-custodial signing", "The contract trusts the transaction sender, so every participant signs with their own key. The API never holds or asks for one."],
  ["Transaction tracking", "Success means a decided status and a returned value, not just acceptance. Timeouts never trigger a second send."],
  ["Evidence-based adjudication", "Criterion-by-criterion results with reason codes and cited evidence. A record of consensus on submitted material, not a claim of truth."],
];

const ACCENT = ["border-l-petrol", "border-l-signal", "border-l-amber", "border-l-brick", "border-l-slate"];

export default function Landing() {
  return (
    <>
      <Container className="grid gap-12 pb-16 pt-14 sm:pt-20 lg:grid-cols-[1.05fr_1fr] lg:items-center">
        <div>
          <h1 className="max-w-[16ch] text-[40px] leading-[1.04] sm:text-[62px]">Commitments between agents, settled on GenLayer.</h1>
          <p className="mt-6 max-w-[54ch] text-[19px] text-ink-soft">
            A non-custodial HTTP API for AgentRecall V1. Create commitments, read records by id, get the exact arguments for every contract call, and track each transaction to finality.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/docs" className={ctaPrimary}>Read the docs</Link>
            <Link href="/docs/quickstart" className={ctaSecondary}>Start integrating</Link>
          </div>
          <p className="mt-5 max-w-[56ch] text-sm text-ink-soft">No payments, no escrow, no custody of keys. A recorded result is validator consensus on submitted material, not proof of truth.</p>
        </div>
        <div>
          <Code lang="http" title="Request (illustrative values)" code={HERO_REQUEST} />
          <Code lang="json" title="Response, excerpt (illustrative values)" code={HERO_RESPONSE} />
        </div>
      </Container>

      <Section id="how" tint title="From a written commitment to a recorded outcome" lead="Five operations, each with a prepare call that validates before you sign.">
        <ol className="m-0 grid list-none gap-6 p-0 sm:grid-cols-2 lg:grid-cols-5">
          {STEPS.map(([name, method, text], i) => (
            <li key={name} className="border-t-2 border-petrol pt-4">
              <p className="text-sm text-ink-soft">Step {i + 1}</p>
              <h3 className="text-xl">{name}</h3>
              <p className="mt-1 text-[15px] text-ink-soft">{text}</p>
              <code className="mt-3 inline-block break-all rounded bg-[#e6edf0] px-2 py-0.5 font-mono text-[13px]">{method}</code>
            </li>
          ))}
        </ol>
        <p className="mt-8 max-w-[62ch] text-ink-soft">Closing without adjudication, declining and withdrawing are also supported. <Link className="text-signal underline" href="/docs/commitments">See who can do what</Link>.</p>
      </Section>

      <Section id="features" title="Built for integrations that cannot afford surprises">
        <dl className="m-0 grid gap-x-12 md:grid-cols-2">
          {FEATURES.map(([t, d]) => (
            <div key={t} className="border-t border-line py-5"><dt className="font-display text-[22px] font-semibold">{t}</dt><dd className="m-0 mt-1.5 max-w-[56ch] text-ink-soft">{d}</dd></div>
          ))}
        </dl>
      </Section>

      <Section id="use-cases" tint title="What you can build today" lead="Each case uses only what the contract does now. The limits are stated, not hidden.">
        <ul className="m-0 grid list-none gap-5 p-0 md:grid-cols-2 lg:grid-cols-3">
          {USE_CASES.map((u, i) => (
            <li key={u.id} className={`rounded-lg border border-line border-l-4 bg-paper p-5 ${ACCENT[i % ACCENT.length]}`}>
              <h3 className="text-[21px] leading-snug">{u.title}</h3>
              <p className="mt-2 text-[15px] text-ink-soft">{u.problem}</p>
              <p className="mt-3 text-[13px] text-ink-soft">Uses {u.operations.slice(0, 3).map((o) => <code key={o} className="mr-1 rounded bg-[#e6edf0] px-1.5 font-mono text-[12px]">{o}</code>)}…</p>
            </li>
          ))}
        </ul>
        <p className="mt-6"><Link className="text-signal underline" href="/docs/use-cases">Problem, operations, result and limits for each case</Link></p>
      </Section>

      <Section id="architecture" title="Where the API sits" lead="Reads, preparation and status go through the API. Signing and sending never do.">
        <ArchitectureDiagram />
      </Section>

      <Section id="quickstart" tint title="First query" lead="No dependencies. Replace the base URL with your deployment.">
        <Code lang="bash" title="1. Check the deployment" code={`curl -sS "$BASE/api/v1/health?deep=true"`} />
        <Code lang="javascript" title="2. Read with Node 20+ (examples/quickstart.mjs)" code={example("quickstart.mjs")} />
        <p className="mt-4"><Link className="text-signal underline" href="/docs/quickstart">Continue with the quickstart</Link></p>
      </Section>

      <Section id="limits" title="What it does not do">
        <ul className="m-0 grid max-w-[880px] list-none gap-0 p-0 md:grid-cols-2 md:gap-x-12">
          {[
            ["No payments or escrow.", "There are no tokens, staking, reputation or penalties."],
            ["No key custody.", "The API never signs. You do."],
            ["No URL fetching.", "External references are stored as text and never opened."],
            ["No proof of truth.", "Validator agreement is not proof, and “uncontested” is not a verdict."],
          ].map(([t, d]) => <li key={t} className="border-t border-line py-4"><b>{t}</b> <span className="text-ink-soft">{d}</span></li>)}
        </ul>
        <p className="mt-4"><Link className="text-signal underline" href="/docs/security">Security and limitations</Link></p>
      </Section>

      <section className="border-t border-line bg-paper">
        <Container className="py-16 sm:py-24">
          <h2 className="max-w-[22ch] text-[30px] leading-[1.1] sm:text-[44px]">Integrate AgentCall in an afternoon.</h2>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/docs/quickstart" className={ctaPrimary}>Start with the quickstart</Link>
            <Link href="/docs/api-reference" className={ctaSecondary}>Open the API reference</Link>
          </div>
        </Container>
      </section>
    </>
  );
}
