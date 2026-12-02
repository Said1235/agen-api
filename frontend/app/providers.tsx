"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { WalletProvider } from "@/lib/genlayer/wallet";
import { TxProvider } from "@/lib/transactions/TxProvider";

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 2000, refetchOnWindowFocus: true } } }));
  return (
    <QueryClientProvider client={client}>
      <WalletProvider>
        <TxProvider>{children}</TxProvider>
      </WalletProvider>
    </QueryClientProvider>
  );
}
