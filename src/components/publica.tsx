"use client";

/* eslint-disable @next/next/no-img-element -- la imagen es de cualquier dominio */
import { useEffect } from "react";
import Link from "next/link";
import { HandHeart } from "lucide-react";
import { useQuery } from "@/lib/api";
import { useSession } from "@/lib/auth/cliente";
import { EmptyState } from "./aviso";
import { ContributeForm } from "./aportar";
import { formatDate, StatusBadge, ContributionList, ProgressBar } from "./colecta";
import { Share } from "./compartir";
import type { Resumen } from "./gestion";
import { Brand } from "./marca";

const PASOS = [
  "Abre la colecta.",
  "Elige cuánto quieres aportar.",
  "Selecciona SOL o USDC.",
  "Confirma tu aporte.",
  "Consulta el resultado.",
];

/** Página pública: se puede ver sin iniciar sesión. */
export function PublicCollection({ inicial, url }: { inicial: Resumen; url: string }) {
  const { autenticado } = useSession();
  const { datos, cargando, reload } = useQuery<Resumen>(
    `/api/collections/${inicial.collection.id}/summary`,
  );
  const { collection: c, contributions } = datos ?? inicial;

  useEffect(() => {
    if (cargando) return;
    const reloj = setTimeout(reload, 20_000);
    return () => clearTimeout(reloj);
  }, [cargando, reload]);

  return (
    <main className="min-h-screen flex-1 bg-base-100 text-base-content">
      <header className="bg-secondary text-secondary-content">
        <div className="mx-auto flex max-w-3xl items-center justify-between p-4">
          <Brand />
          <Link
            href={autenticado ? "/dashboard" : "/login"}
            className="btn btn-sm btn-ghost text-secondary-content hover:text-secondary"
          >
            {autenticado ? "Mi panel" : "Iniciar sesión"}
          </Link>
        </div>
      </header>

      <article className="mx-auto max-w-3xl p-5 md:py-10">
        {c.imageUrl && (
          <img
            src={c.imageUrl}
            alt=""
            referrerPolicy="no-referrer"
            className="mb-6 aspect-video w-full rounded-2xl object-cover"
          />
        )}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h1 className="text-3xl font-black break-words md:text-4xl">
            {c.title}
          </h1>
          <StatusBadge estado={c.status} />
        </div>
        <p className="mt-1 text-sm opacity-60">Organiza {c.organizerName}</p>
        <p className="mt-4 break-words whitespace-pre-line">{c.description}</p>

        <div className="mt-6 rounded-2xl border border-base-300 p-6">
          <ProgressBar colecta={c} />
          <p className="mt-4 text-sm opacity-60">
            {c.participants} participantes · hasta {formatDate(c.deadline)}
          </p>
          {c.acceptsContributions && (
            <a href="#aportar" className="btn btn-primary mt-4 w-full rounded-xl">
              <HandHeart size={19} />
              Quiero aportar
            </a>
          )}
        </div>

        <div className="mt-5">
          <Share url={url} titulo={c.title} />
        </div>

        <section id="aportar" className="mt-10 scroll-mt-4">
          <h2 className="mb-4 text-xl font-bold">Tu aporte</h2>
          {c.acceptsContributions ? (
            c.isOwner ? (
              <EmptyState>
                Esta colecta es tuya.{" "}
                <Link className="link" href={`/colectas/${c.id}`}>
                  Administrarla
                </Link>
              </EmptyState>
            ) : (
              <ContributeForm colectaId={c.id} slug={c.slug} onConfirm={reload} />
            )
          ) : (
            <EmptyState>Esta colecta ya no recibe aportes.</EmptyState>
          )}
        </section>

        <section className="mt-10">
          <h2 className="mb-4 text-xl font-bold">Cómo participar</h2>
          <ol className="grid gap-3 sm:grid-cols-5">
            {PASOS.map((paso, i) => (
              <li key={paso} className="rounded-2xl border border-base-300 p-4">
                <span className="text-lg font-black text-primary">{i + 1}</span>
                <p className="mt-1 text-sm">{paso}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="mt-10">
          <h2 className="mb-2 text-xl font-bold">Aportes verificados</h2>
          {contributions.length === 0 ? (
            <EmptyState>Sé la primera persona en aportar.</EmptyState>
          ) : (
            <div suppressHydrationWarning>
              <ContributionList aportes={contributions} />
            </div>
          )}
        </section>
      </article>
    </main>
  );
}
