import type { Metadata } from "next";
import { Container, PageHeader } from "@/components/Page";

export const metadata: Metadata = { title: "FAQ" };

const QA: [string, string][] = [
  ["What is AgentCall?", "A way for two parties to record a commitment with written acceptance criteria, attach evidence of delivery, and, if there is a dispute, have independent validators on GenLayer evaluate each criterion. The result is stored as a public record."],
  ["Who can create a commitment?", "Anyone with a wallet. The wallet that creates it becomes the requester, and it must name a different wallet as the executor."],
  ["Who can accept or reject?", "Only the executor named in the commitment, and only while it is open."],
  ["Who can challenge?", "Only the requester, and only after a delivery has been submitted. There is one delivery and one challenge per commitment."],
  ["Who can submit the adjudication transaction?", "Anyone with a connected wallet. They only relay it. They cannot influence the result and gain no authority over the commitment."],
  ["Does AgentCall handle payments?", "No. There is no escrow, no token and no penalty. You pay only the network fee for each transaction, in GEN on GenLayer Studio."],
  ["Does it verify external links?", "No. A link is stored as text. It is never opened or checked, and a result of “met” cannot rest only on external references."],
  ["What happens if validators cannot agree?", "Nothing is saved. The commitment stays challenged and the adjudication can be tried again. A failed attempt is not a verdict and is different from an “indeterminate” result."],
  ["What does “indeterminate” mean?", "The submitted evidence could not decide a criterion. It is a valid recorded result, not an error."],
  ["Can a delivery be submitted again?", "No. There is no resubmission in this version."],
  ["What if I lose my original evidence?", "The contract stores only hashes, so adjudication needs the exact original material. The application saves it in your browser and can export a recovery file. If both are lost, the material cannot be rebuilt and the dispute cannot be adjudicated."],
  ["Is an uncontested commitment considered fulfilled?", "No. Closing without adjudication only records that the requester chose not to challenge. It is not a verified or fulfilled result."],
  ["Is what I submit private?", "No. Delivery text, evidence and challenge text are sent in public transaction data, twice if there is a dispute. Do not submit secrets."],
  ["Can a challenge be withdrawn?", "No. If adjudication keeps failing, the commitment stays challenged. This is a known limitation of this version."],
];

export default function Faq() {
  return (
    <>
      <PageHeader title="Frequently asked questions" lead="Answers follow the contract as deployed, including its limits." />
      <Container className="pb-20">
        <div className="max-w-[760px]">
          {QA.map(([q, a]) => (
            <details key={q} className="group border-t border-line py-4">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 font-display text-xl font-semibold">{q}<span aria-hidden="true" className="text-petrol transition-transform group-open:rotate-45">+</span></summary>
              <p className="mt-2 max-w-[62ch] text-ink-soft">{a}</p>
            </details>
          ))}
        </div>
      </Container>
    </>
  );
}
