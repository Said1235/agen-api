"use client";

import { useParams } from "next/navigation";
import { DossierView } from "@/components/DossierView";

export default function CommitmentPage() {
  const { id } = useParams<{ id: string }>();
  return <DossierView id={decodeURIComponent(id)} />;
}
