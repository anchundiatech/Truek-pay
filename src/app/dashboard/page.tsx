"use client";

import Link from "next/link";
import { ArrowUpRight, Plus } from "lucide-react";
import { Notice, Loading, EmptyState } from "@/components/aviso";
import { ContributionList, CollectionCard } from "@/components/colecta";
import { PageLayout } from "@/components/pagina";
import { useQuery } from "@/lib/api";
import { formatUsd } from "@/lib/montos";
import type { AporteDto, ColectaDto, Red } from "@/lib/tipos";

interface Panel {
  network: Red;
  totalUsdc: number;
  participants: number;
  active: number;
  collections: ColectaDto[];
  activity: AporteDto[];
}

export default function Dashboard() {
  return (
    <PageLayout activo="dashboard">
      <Content />
    </PageLayout>
  );
}

function Content() {
  const { datos, error, cargando, reload } =
    useQuery<Panel>("/api/dashboard");

  return (
    <>
      <header className="mb-10 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-semibold">Dashboard</h1>
        <Link href="/colectas/nueva" className="btn btn-primary">
          <Plus size={18} strokeWidth={1.5} />
          Create collection
        </Link>
      </header>

      {error && <Notice retry={reload}>{error}</Notice>}
      {!datos && cargando && <Loading />}

      {datos && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr]">
            <article className="rounded-2xl bg-secondary p-6 text-secondary-content sm:col-span-2 lg:col-span-1">
              
              <p className="text-sm opacity-70">Total raised</p>
              <p className="mt-2 text-4xl font-semibold">
                {formatUsd(datos.totalUsdc)}
              </p>
              <p className="mt-3 text-xs opacity-70">
                Verified USDC
                {datos.network === "devnet" && " · test network"}
              </p>
            </article>
            <Stat
              titulo="Participants"
              valor={datos.participants}
              nota="Across all your collections"
            />
            <Stat
              titulo="Active collections"
              valor={datos.active}
              nota="Open for contributions"
            />
          </div>

          <div className="mt-12">
            <div className="mb-6 flex items-center justify-between">
              <h2 className="text-xl font-semibold">Your collections</h2>
              <Link href="/colectas" className="btn btn-ghost btn-sm">
                View all <ArrowUpRight size={18} strokeWidth={1.5} />
              </Link>
            </div>
            {datos.collections.length === 0 && (
              <EmptyState jar>You have no collections yet. Create the first one</EmptyState>
            )}
            <div className="grid gap-5 lg:grid-cols-2">
              {datos.collections.slice(0, 4).map((c) => (
                <CollectionCard key={c.id} colecta={c} />
              ))}
            </div>
          </div>

          <div className="mt-12">
            <h2 className="mb-4 text-xl font-semibold">Recent activity</h2>
            {datos.activity.length === 0 ? (
              <EmptyState jar>Verified contributions will show up here</EmptyState>
            ) : (
              <ContributionList aportes={datos.activity} privado />
            )}
          </div>
        </>
      )}
    </>
  );
}

function Stat({
  titulo,
  valor,
  nota,
}: {
  titulo: string;
  valor: number;
  nota: string;
}) {
  return (
    <article className="rounded-2xl border border-base-300 bg-base-100 p-6">
      
      <p className="text-sm opacity-70">{titulo}</p>
      <p className="mt-2 text-3xl font-semibold">{valor}</p>
      <p className="mt-3 text-xs opacity-70">{nota}</p>
    </article>
  );
}
