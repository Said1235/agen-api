import Link from "next/link";
import { CONTRACT_ADDRESS, NETWORK, explorerAddressUrl, isContractConfigured } from "@/lib/config";

export const CONTRACT_REPO = "https://github.com/Said1235/Agentrecall-v1";

const LINKS = [
  { href: "/docs", label: "Docs" },
  { href: "/docs/api-reference", label: "API reference" },
  { href: "/how-it-works", label: "How it works" },
  { href: "/protocol", label: "Protocol" },
  { href: "/faq", label: "FAQ" },
];

export function Brand() {
  return (
    <Link href="/" className="flex items-center gap-2.5 font-display text-[22px] font-bold tracking-tight">
      <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true">
        <rect x="2" y="5" width="15" height="15" rx="2" fill="none" stroke="#1E6266" strokeWidth="2" />
        <rect x="9" y="8" width="15" height="15" rx="2" fill="#456BB3" opacity=".9" />
      </svg>
      AgentCall
    </Link>
  );
}

const launch = "inline-flex min-h-11 items-center justify-center rounded-md border border-petrol bg-petrol px-4 text-[15px] font-semibold text-white hover:bg-[#184f52]";

export function SiteNav() {
  return (
    <header className="border-b border-line bg-paper">
      <nav aria-label="Main" className="mx-auto flex max-w-[1200px] items-center justify-between gap-4 px-4 py-3 sm:px-8">
        <Brand />
        <ul className="m-0 hidden list-none items-center gap-7 p-0 text-[15px] md:flex">
          {LINKS.map((l) => <li key={l.href}><Link className="hover:text-petrol" href={l.href}>{l.label}</Link></li>)}
        </ul>
        <div className="hidden md:block"><Link href="/app" className={launch}>Open web app</Link></div>
        <details className="relative md:hidden">
          <summary className="flex min-h-11 cursor-pointer list-none items-center rounded-md border border-line px-4 text-[15px] font-semibold">Menu</summary>
          <ul className="absolute right-0 z-20 m-0 mt-2 grid w-56 list-none gap-1 rounded-xl border border-line bg-paper p-3 shadow-xl">
            {LINKS.map((l) => <li key={l.href}><Link className="flex min-h-11 items-center px-2" href={l.href}>{l.label}</Link></li>)}
            <li><Link href="/app" className={`${launch} w-full`}>Open web app</Link></li>
          </ul>
        </details>
      </nav>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-paper">
      <div className="mx-auto grid max-w-[1200px] gap-10 px-4 py-12 sm:px-8 md:grid-cols-5">
        <div>
          <Brand />
          <p className="mt-3 max-w-[30ch] text-sm text-ink-soft">A clear record of what was agreed, what was delivered, and how a dispute ended.</p>
        </div>
        <div>
          <h2 className="font-sans text-sm font-semibold">Product</h2>
          <ul className="m-0 mt-3 grid list-none gap-2 p-0 text-sm">
            {LINKS.map((l) => <li key={l.href}><Link className="text-ink-soft hover:text-petrol" href={l.href}>{l.label}</Link></li>)}
          </ul>
        </div>
        <div>
          <h2 className="font-sans text-sm font-semibold">Developers</h2>
          <ul className="m-0 mt-3 grid list-none gap-2 p-0 text-sm">
            <li><Link className="text-ink-soft hover:text-petrol" href="/docs/quickstart">Quickstart</Link></li>
            <li><Link className="text-ink-soft hover:text-petrol" href="/docs/api-reference">API reference</Link></li>
            <li><a className="text-ink-soft hover:text-petrol" href="/api/v1/openapi.json">OpenAPI 3.1</a></li>
            <li><Link className="text-ink-soft hover:text-petrol" href="/docs/use-cases">Use cases</Link></li>
          </ul>
        </div>
        <div>
          <h2 className="font-sans text-sm font-semibold">Web application</h2>
          <ul className="m-0 mt-3 grid list-none gap-2 p-0 text-sm">
            <li><Link className="text-ink-soft hover:text-petrol" href="/app">Workspace</Link></li>
            <li><Link className="text-ink-soft hover:text-petrol" href="/app/create">New commitment</Link></li>
            <li><Link className="text-ink-soft hover:text-petrol" href="/app/recovery">Recovery files</Link></li>
          </ul>
        </div>
        <div>
          <h2 className="font-sans text-sm font-semibold">Contract and network</h2>
          <ul className="m-0 mt-3 grid list-none gap-2 p-0 text-sm text-ink-soft">
            <li><a className="hover:text-petrol" href={CONTRACT_REPO} target="_blank" rel="noreferrer">Contract repository</a></li>
            <li><a className="hover:text-petrol" href={`${CONTRACT_REPO}/tree/main/docs`} target="_blank" rel="noreferrer">Contract documentation</a></li>
            {isContractConfigured() && <li><a className="hover:text-petrol" href={explorerAddressUrl(CONTRACT_ADDRESS)} target="_blank" rel="noreferrer">Deployed contract</a></li>}
            <li>{NETWORK.name}, chain {NETWORK.chainId}</li>
            <li><a className="hover:text-petrol" href={NETWORK.explorerUrl} target="_blank" rel="noreferrer">Studio explorer</a></li>
          </ul>
        </div>
      </div>
    </footer>
  );
}
