"use client";

/* eslint-disable @next/next/no-img-element -- la imagen es de cualquier dominio */
import { useEffect } from "react";
import Link from "next/link";
import { HandHeart } from "lucide-react";
import { useQuery } from "@/lib/api";
import { useSession } from "@/lib/auth/cliente";
import { EmptyState } from "./aviso";
import { ContributeForm } from "./aportar";
import { WalletPayment } from "./pago-wallet";
import { countParticipants, formatDate, StatusBadge, ContributionList, ProgressBar, ShareSummary } from "./colecta";
import { Share } from "./compartir";
import type { Resumen } from "./gestion";
import { Brand } from "./marca";

const PASOS = [
  "Open the collection",
  "Connect your wallet",
  "Choose USDC or SOL",
  "Confirm your contribution",
  "Check the result",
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
          <Brand href="/" />
          <Link
            href={autenticado ? "/dashboard" : "/login"}
            className="btn btn-sm btn-ghost text-secondary-content hover:text-base-content"
          >
            {autenticado ? "My dashboard" : "Log in"}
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
          <h1 className="text-3xl font-semibold break-words md:text-4xl">
            {c.title}
          </h1>
          <StatusBadge estado={c.status} />
        </div>
        <p className="mt-1 text-sm opacity-70">Organized by {c.organizerName}</p>
        <p className="mt-4 break-words whitespace-pre-line">{c.description}</p>

        <div className="mt-6 rounded-2xl border border-base-300 p-6">
          <ProgressBar colecta={c} />
          <ShareSummary colecta={c} />
          <p className="mt-4 text-sm opacity-70">
            {countParticipants(c.participants)} · until {formatDate(c.deadline)}
          </p>
          {c.acceptsContributions && (
            <a href="#aportar" className="btn btn-primary mt-4 w-full">
              <HandHeart size={18} strokeWidth={1.5} />
              Contribute
            </a>
          )}
        </div>

        <div className="mt-5">
          <Share url={url} titulo={c.title} colectaId={c.id} payUrl={c.payUrl} share={c.shareUsdc} />
        </div>

        <section id="aportar" className="mt-12 scroll-mt-4">
          <h2 className="mb-4 text-xl font-semibold">Your contribution</h2>
          {c.acceptsContributions ? (
            c.isOwner ? (
              <EmptyState>
                This collection is yours.{" "}
                <Link className="link" href={`/colectas/${c.id}`}>
                  Manage it
                </Link>
              </EmptyState>
            ) : (
              <>
                <WalletPayment
                  colectaId={c.id}
                  url={url}
                  share={c.shareUsdc}
                  onConfirm={reload}
                />
                <div className="mt-8 border-t border-base-300 pt-6">
                  <h3 className="mb-3 font-semibold">Or pay with your TRUEK PAY wallet</h3>
                  <ContributeForm colectaId={c.id} slug={c.slug} onConfirm={reload} />
                </div>
              </>
            )
          ) : (
            <EmptyState>This collection no longer accepts contributions</EmptyState>
          )}
        </section>

        <section className="mt-12">
          <h2 className="mb-4 text-xl font-semibold">How to take part</h2>
          <ol className="grid gap-4 sm:grid-cols-5">
            {PASOS.map((paso, i) => (
              <li key={paso} className="border-t border-base-300 pt-3">
                <span className="font-mono text-sm opacity-70">{i + 1}</span>
                <p className="mt-1 text-sm">{paso}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="mt-12">
          <h2 className="mb-2 text-xl font-semibold">Verified contributions</h2>
          {contributions.length === 0 ? (
            <EmptyState jar>Be the first to contribute</EmptyState>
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
