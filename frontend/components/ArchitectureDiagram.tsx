/** Who talks to whom. Reads and tracking go through the API; signing never does. */
export function ArchitectureDiagram() {
  const box = "fill-paper stroke-line";
  const t = "fill-ink font-sans";
  return (
    <figure className="m-0">
      <svg viewBox="0 0 880 340" role="img" aria-labelledby="arch-t arch-d" className="h-auto w-full">
        <title id="arch-t">AgentCall architecture</title>
        <desc id="arch-d">Your application and wallet talk to the AgentCall API for reads, argument preparation and status, and sign and send transactions directly to the GenLayer Studionet RPC, which reaches the AgentRecall contract.</desc>
        <defs><marker id="ar" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#1E6266" /></marker></defs>
        <rect x="10" y="40" width="190" height="90" rx="10" className={box} strokeWidth="1.5" />
        <text x="105" y="76" textAnchor="middle" className={t} fontSize="17" fontWeight="600">Your application</text>
        <text x="105" y="100" textAnchor="middle" className={t} fontSize="13">or autonomous agent</text>
        <rect x="10" y="200" width="190" height="90" rx="10" className={box} strokeWidth="1.5" />
        <text x="105" y="236" textAnchor="middle" className={t} fontSize="17" fontWeight="600">Wallet or account</text>
        <text x="105" y="260" textAnchor="middle" className={t} fontSize="13">holds the participant’s key</text>
        <rect x="345" y="40" width="190" height="90" rx="10" fill="#E8F1F1" stroke="#1E6266" strokeWidth="2" />
        <text x="440" y="76" textAnchor="middle" className={t} fontSize="17" fontWeight="600">AgentCall API</text>
        <text x="440" y="100" textAnchor="middle" className={t} fontSize="13">reads · prepare · status</text>
        <rect x="345" y="200" width="190" height="90" rx="10" className={box} strokeWidth="1.5" />
        <text x="440" y="236" textAnchor="middle" className={t} fontSize="17" fontWeight="600">Studionet RPC</text>
        <text x="440" y="260" textAnchor="middle" className={t} fontSize="13">chain 61999</text>
        <rect x="680" y="200" width="190" height="90" rx="10" className={box} strokeWidth="1.5" />
        <text x="775" y="236" textAnchor="middle" className={t} fontSize="17" fontWeight="600">AgentRecall V1</text>
        <text x="775" y="260" textAnchor="middle" className={t} fontSize="13">Intelligent Contract</text>
        <path d="M200 85 H345" stroke="#1E6266" strokeWidth="2" fill="none" markerEnd="url(#ar)" markerStart="url(#ar)" />
        <text x="272" y="76" textAnchor="middle" className={t} fontSize="12">HTTP</text>
        <path d="M105 130 V200" stroke="#456BB3" strokeWidth="2" fill="none" markerEnd="url(#ar)" />
        <text x="118" y="170" className={t} fontSize="12">sign</text>
        <path d="M200 245 H345" stroke="#456BB3" strokeWidth="2" fill="none" markerEnd="url(#ar)" />
        <text x="272" y="236" textAnchor="middle" className={t} fontSize="12">signed tx</text>
        <path d="M440 130 V200" stroke="#1E6266" strokeWidth="2" fill="none" markerEnd="url(#ar)" markerStart="url(#ar)" strokeDasharray="5 4" />
        <text x="452" y="170" className={t} fontSize="12">reads</text>
        <path d="M535 245 H680" stroke="#1E6266" strokeWidth="2" fill="none" markerEnd="url(#ar)" markerStart="url(#ar)" />
        <text x="607" y="236" textAnchor="middle" className={t} fontSize="12">consensus</text>
        <text x="640" y="95" className={t} fontSize="14" fontWeight="600">The API never holds a key</text>
        <text x="640" y="116" className={t} fontSize="13">and never signs. The contract sees</text>
        <text x="640" y="136" className={t} fontSize="13">each participant’s real address.</text>
      </svg>
      <figcaption className="mt-2 text-sm text-ink-soft">Teal arrows: reads, preparation and status through the API. Blue arrows: signing and sending, which never pass through the API.</figcaption>
    </figure>
  );
}
