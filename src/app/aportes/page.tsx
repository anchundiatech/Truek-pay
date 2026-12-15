"use client";

import { RefreshCw } from "lucide-react";
import { Notice, Loading, EmptyState } from "@/components/aviso";
import { ContributionList } from "@/components/colecta";
import { PageLayout } from "@/components/pagina";
import { useQuery } from "@/lib/api";
import type { AporteDto } from "@/lib/tipos";

export default function MyContributionsPage() {
  return (
    <PageLayout activo="aportes">
      <Content />
    </PageLayout>
  );
}

function Content() {
  const { datos, error, cargando, reload } =
    useQuery<AporteDto[]>("/api/contributions");

  return (
    <div className="max-w-3xl">
      <header className="mb-6 flex items-center justify-between">
        <h1 className="text-3xl font-semibold">My contributions</h1>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={reload}
          disabled={cargando}
        >
          <RefreshCw size={18} strokeWidth={1.5} className={cargando ? "animate-spin" : ""} />
          Refresh
        </button>
      </header>
      {error && <Notice retry={reload}>{error}</Notice>}
      {!datos && cargando && <Loading />}
      {datos?.length === 0 && <EmptyState jar>You have not contributed yet</EmptyState>}
      {datos && <ContributionList aportes={datos} privado />}
    </div>
  );
}
