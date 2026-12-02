import { AdjudicationView } from "./AdjudicationView";
import { RailItem } from "./Rail";
import { TxStrip } from "./TxViews";
import { ILLUSTRATIVE_ADJUDICATION, ILLUSTRATIVE_COMMITMENT } from "@/lib/illustrative";

/** Built from the same components as the application. Data is illustrative and labelled as such. */
export function ProductPreview() {
  return (
    <figure className="m-0 overflow-hidden rounded-xl border border-line bg-paper" aria-label="Illustrative preview of a commitment dossier">
      <figcaption className="border-b border-line bg-mist px-5 py-2.5 text-sm text-ink-soft">
        <b className="text-ink">Illustrative example.</b> This is not a real commitment and is not read from the contract.
      </figcaption>
      <div className="grid gap-8 p-5 sm:p-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div>
          <h3 className="font-display text-[25px] leading-tight">{ILLUSTRATIVE_COMMITMENT.description}</h3>
          <p className="mb-6 mt-1 text-sm text-ink-soft">Adjudicated</p>
          <ol className="rail" aria-label="Lifecycle of the illustrative commitment">
            <RailItem state="done" title="Terms">
              <ul className="m-0 list-none p-0 text-[15px]">
                {ILLUSTRATIVE_COMMITMENT.criteria.map((c) => (
                  <li key={c.id} className="grid grid-cols-[40px_1fr] gap-2 border-t border-line py-2"><span className="chip justify-self-start">{c.id}</span><span>{c.text}</span></li>
                ))}
              </ul>
            </RailItem>
            <RailItem state="done" title="Accepted"><p className="text-[15px] text-ink-soft">The executor accepted the terms.</p></RailItem>
            <RailItem state="done" title="Delivery"><p className="text-[15px] text-ink-soft">One delivery submitted. Only hashes are stored on-chain.</p></RailItem>
            <RailItem state="done" title="Dispute"><p className="text-[15px] text-ink-soft">The requester challenged the delivery.</p></RailItem>
            <RailItem state="current" title="Adjudication"><p className="text-[15px] text-ink-soft">Validators evaluated every criterion. Result on the right.</p></RailItem>
          </ol>
          <div className="mt-2">
            <p className="text-sm font-semibold">Transaction (network)</p>
            <TxStrip phase="finalized" success />
            <p className="text-[13px] text-ink-soft">Finalized and the contract call succeeded</p>
          </div>
        </div>
        <div>
          <AdjudicationView a={ILLUSTRATIVE_ADJUDICATION} c={ILLUSTRATIVE_COMMITMENT} provisional={false} />
        </div>
      </div>
    </figure>
  );
}
