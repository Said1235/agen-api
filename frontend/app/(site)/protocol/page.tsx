import type { Metadata } from "next";
import { Container, PageHeader } from "@/components/Page";
import { CONTRACT_REPO } from "@/components/Site";
import { CONTRACT_ADDRESS, NETWORK, explorerAddressUrl, isContractConfigured } from "@/lib/config";
import { DOCUMENTED_LIMITS as L } from "@/lib/contracts/limits";

export const metadata: Metadata = { title: "Protocol" };

const H = ({ children }: { children: string }) => <h2 className="mt-12 text-[28px] leading-tight">{children}</h2>;
const P = ({ children }: { children: React.ReactNode }) => <p className="mt-3 max-w-[66ch] text-ink-soft">{children}</p>;

export default function Protocol() {
  return (
    <>
      <PageHeader title="How the protocol works" lead="AgentCall is a single GenLayer Intelligent Contract called AgentRecall V1. This page describes what it does, what it cannot do, and what is still open." />
      <Container className="pb-20">
        <H>What is stored on-chain</H>
        <P>Commitments (terms and criteria), hashes of the delivery and the challenge, and the adjudication record. The original delivery, evidence and challenge material is not stored: it is sent again at adjudication and checked against the hashes before any validator runs.</P>
        <P>Records are written once and never edited. The only value that changes is the commitment’s status.</P>

        <H>How adjudication reaches a result</H>
        <ol className="mt-3 max-w-[66ch] list-decimal pl-5 text-ink-soft">
          <li>Anyone sends the original material. If it does not match the stored hashes, the transaction fails and nothing changes.</li>
          <li>A leader validator proposes a result in a closed vocabulary: for every criterion, met, not met or cannot be decided, with fixed reason codes and the ids of the evidence it relied on. There is no free text.</li>
          <li>Each other validator checks the proposal’s structure, evaluates every criterion on its own without seeing the leader’s answer, and requires the same outcome for each criterion.</li>
          <li>A second independent check confirms the cited evidence supports the claims.</li>
          <li>Only after consensus is the record written. A technical failure never produces a verdict, and the attempt can be repeated.</li>
        </ol>
        <P>The overall outcome (fulfilled, partially fulfilled, not fulfilled, or indeterminate) is derived from the criterion results. “Indeterminate” is a legitimate result, not an error.</P>

        <H>Limits</H>
        <dl className="mt-3 grid max-w-[640px] gap-x-8 text-[15px] sm:grid-cols-2">
          {([
            ["Description", `${L.descriptionBytes} bytes`], ["Criteria", `up to ${L.maxCriteria}, ${L.criterionTextBytes} bytes each`],
            ["Delivery text", `${L.contentBytes} bytes`], ["Executor evidence", `up to ${L.maxEvidence} items, ${L.evidenceItemBytes} bytes each, ${L.evidenceTotalBytes} total`],
            ["Challenge statement", `${L.statementBytes} bytes`], ["Challenge evidence", `up to ${L.maxChallengeEvidence} items, ${L.challengeEvidenceTotalBytes} total`],
            ["Ids", `up to ${L.idChars} characters`], ["Nonce", `up to ${L.nonceChars} characters`],
          ] as const).map(([k, v]) => <div key={k} className="flex justify-between gap-4 border-t border-line py-2"><dt className="text-ink-soft">{k}</dt><dd className="m-0 text-right">{v}</dd></div>)}
        </dl>
        <P>Limits are measured in UTF-8 bytes. The application reads the live values from the contract and uses these only as a fallback.</P>

        <H>What validators cannot do</H>
        <P>They cannot open links, run code, confirm who wrote something, or check facts outside the submitted material. Agreement between validators is not proof of truth, and validators may share the same model biases.</P>

        <H>Open questions about the contract</H>
        <P>An independent read-only audit of the contract is published in its repository. The points that matter to users:</P>
        <ul className="mt-3 max-w-[66ch] list-disc pl-5 text-ink-soft">
          <li><b className="text-ink">Every criterion is evaluated, not only the disputed ones.</b> A challenge on one criterion can produce “not met” on another.</li>
          <li><b className="text-ink">A challenge cannot be withdrawn.</b> If adjudication keeps failing technically, the commitment stays challenged. There is no exit in this version.</li>
          <li><b className="text-ink">Very large submissions may not be adjudicable.</b> The size of the prompt validators receive is not bounded, so inputs near the limits, especially with many non-Latin characters, can fail.</li>
          <li><b className="text-ink">Verification status.</b> The contract’s documentation records that its logic was tested against a stubbed SDK and that real consensus behaviour had not been exercised when those documents were written. Treat results accordingly.</li>
        </ul>

        <H>Network and contract</H>
        <dl className="mt-3 grid max-w-[720px] gap-1 text-[15px]">
          <div className="flex flex-wrap justify-between gap-2 border-t border-line py-2"><dt className="text-ink-soft">Network</dt><dd className="m-0">{NETWORK.name}, chain {NETWORK.chainId}</dd></div>
          <div className="flex flex-wrap justify-between gap-2 border-t border-line py-2"><dt className="text-ink-soft">RPC</dt><dd className="m-0 break-all font-mono text-[14px]">{NETWORK.rpcUrl}</dd></div>
          <div className="flex flex-wrap justify-between gap-2 border-t border-line py-2"><dt className="text-ink-soft">Explorer</dt><dd className="m-0"><a className="text-signal underline" href={NETWORK.explorerUrl} target="_blank" rel="noreferrer">{NETWORK.explorerUrl}</a></dd></div>
          {isContractConfigured() && <div className="flex flex-wrap justify-between gap-2 border-t border-line py-2"><dt className="text-ink-soft">Contract</dt><dd className="m-0 break-all"><a className="font-mono text-[14px] text-signal underline" href={explorerAddressUrl(CONTRACT_ADDRESS)} target="_blank" rel="noreferrer">{CONTRACT_ADDRESS}</a></dd></div>}
          <div className="flex flex-wrap justify-between gap-2 border-t border-line py-2"><dt className="text-ink-soft">Source and audit</dt><dd className="m-0"><a className="text-signal underline" href={CONTRACT_REPO} target="_blank" rel="noreferrer">{CONTRACT_REPO}</a></dd></div>
        </dl>
      </Container>
    </>
  );
}
