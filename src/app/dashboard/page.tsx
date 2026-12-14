"use client";

import Link from "next/link";
import {
  ArrowUpRight,
  CircleDollarSign,
  Plus,
  Users,
  Wallet,
} from "lucide-react";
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
        <div>
          <p className="text-sm opacity-60">Bienvenido a TRUEK PAY</p>
          <h1 className="mt-1 text-3xl font-bold">Tu comunidad crece.</h1>
        </div>
        <Link href="/colectas/nueva" className="btn btn-primary rounded-xl">
          <Plus size={19} />
          Crear colecta
        </Link>
      </header>

      {error && <Notice retry={reload}>{error}</Notice>}
      {!datos && cargando && <Loading />}

      {datos && (
        <>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            <article className="rounded-2xl bg-secondary p-6 text-secondary-content">
              <CircleDollarSign className="mb-5 text-primary" size={28} />
              <p className="text-sm opacity-70">Total recaudado</p>
              <p className="mt-2 text-3xl font-bold">
                {formatUsd(datos.totalUsdc)}
              </p>
              <p className="mt-3 text-xs opacity-60">
                USDC verificados
                {datos.network === "devnet" && " · red de pruebas"}
              </p>
            </article>
            <Stat
              Icon={Users}
              titulo="Participantes"
              valor={datos.participants}
              nota="En todas tus colectas"
            />
            <Stat
              Icon={Wallet}
              titulo="Colectas activas"
              valor={datos.active}
              nota="Actualmente en progreso"
            />
          </div>

          <div className="mt-12">
            <div className="mb-6 flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold">Tus colectas</h2>
                <p className="mt-1 text-sm opacity-60">
                  Sigue el progreso de tus objetivos.
                </p>
              </div>
              <Link href="/colectas" className="btn btn-ghost btn-sm">
                Ver todas <ArrowUpRight size={16} />
              </Link>
            </div>
            {datos.collections.length === 0 && (
              <EmptyState>Todavía no tienes colectas. Crea la primera.</EmptyState>
            )}
            <div className="grid gap-5 lg:grid-cols-2">
              {datos.collections.slice(0, 4).map((c) => (
                <CollectionCard key={c.id} colecta={c} />
              ))}
            </div>
          </div>

          <div className="mt-12">
            <h2 className="mb-4 text-xl font-bold">Actividad reciente</h2>
            {datos.activity.length === 0 ? (
              <EmptyState>Aquí aparecerán los aportes verificados.</EmptyState>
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
  Icon,
  titulo,
  valor,
  nota,
}: {
  Icon: typeof Users;
  titulo: string;
  valor: number;
  nota: string;
}) {
  return (
    <article className="rounded-2xl border border-base-300 bg-base-100 p-6">
      <Icon className="mb-5 text-primary" size={28} />
      <p className="text-sm opacity-60">{titulo}</p>
      <p className="mt-2 text-3xl font-bold">{valor}</p>
      <p className="mt-3 text-xs opacity-60">{nota}</p>
    </article>
  );
}
