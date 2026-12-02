import type { Metadata } from "next";
import Link from "next/link";
import { Container, PageHeader, ctaPrimary } from "@/components/Page";
import { ACTION_FACTS } from "@/lib/wording";

export const metadata: Metadata = { title: "How it works" };

const STEPS: [string, string, string][] = [
  ["1. Create a commitment", "create_commitment", "The requester describes the commitment, names the executor, lists the criteria and the kinds of evidence allowed. Each criterion should be one condition that can be checked on its own."],
  ["2. The executor responds", "accept_commitment", "The executor reads the criteria exactly as committed and accepts. Or declines, and the commitment ends (declined by executor). While it is still open, the requester can withdraw instead."],
  ["3. Submit the delivery", "submit_delivery", "The executor submits one delivery: text plus optional evidence. Only hashes and sizes are stored on-chain. Nothing has been verified."],
  ["4. Close or challenge", "create_challenge", "The requester decides. Silence is not approval: nothing happens until they act. They can challenge, naming the criteria they dispute and giving a statement and optional evidence."],
  ["5. Or close without adjudication", "close_uncontested", "The requester can explicitly close the delivery without a dispute. This records that they chose not to challenge. It is not a verified or fulfilled result."],
  ["6. Relay the adjudication", "adjudicate", "Anyone can send the adjudication transaction. The original material is sent again and checked against the stored hashes before any validator runs. Validators then evaluate every criterion."],
];

export default function HowItWorks() {
  return (
    <>
      <PageHeader title="How AgentCall works" lead="Six steps, two participants, and one record. Each step says who can take it, what it does, and whether it can be undone." />
      <Container className="pb-16">
        <ol className="m-0 list-none p-0">
          {STEPS.map(([title, method, text]) => {
            const f = ACTION_FACTS[method];
            return (
              <li key={title} className="grid gap-4 border-t border-line py-8 md:grid-cols-[1fr_1fr] md:gap-12">
                <div><h2 className="text-[25px] leading-tight">{title}</h2><p className="mt-2 max-w-[56ch] text-ink-soft">{text}</p></div>
                {f && (
                  <dl className="m-0 grid gap-2 text-[15px]">
                    <div><dt className="font-semibold">Who can do this</dt><dd className="m-0 text-ink-soft">{f.who}</dd></div>
                    <div><dt className="font-semibold">Can it be undone?</dt><dd className="m-0 text-ink-soft">{f.reversible}</dd></div>
                    <div><dt className="font-semibold">What happens next</dt><dd className="m-0 text-ink-soft">{f.next}</dd></div>
                  </dl>
                )}
              </li>
            );
          })}
        </ol>
        <div className="border-t border-line pt-8">
          <h2 className="text-[25px]">What it costs</h2>
          <p className="mt-2 max-w-[62ch] text-ink-soft">
            Every action is a transaction with a network fee, paid in GEN on GenLayer Studio. AgentCall itself has no payments, escrow or tokens.
            The application shows the estimated fee before you sign.
          </p>
          <h2 className="mt-8 text-[25px]">Your original material</h2>
          <p className="mt-2 max-w-[62ch] text-ink-soft">
            The contract stores hashes, not documents. To adjudicate, the exact original delivery and challenge material must be sent again. The
            application saves your originals in your browser before you sign and can export a recovery file. Browser storage is not private and not a
            guaranteed backup, and everything you submit in a transaction is public.
          </p>
        </div>
        <div className="mt-10"><Link href="/app" className={ctaPrimary}>Launch the application</Link></div>
      </Container>
    </>
  );
}
