"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ExternalLink,
  Lock,
  Pencil,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { getErrorMessage, useApi, useQuery } from "@/lib/api";
import { shorten, formatUsd } from "@/lib/montos";
import type { AporteDto, ColectaDto, Red } from "@/lib/tipos";
import { Notice, Loading, EmptyState } from "./aviso";
import { countParticipants, formatDate, StatusBadge, ContributionList, ProgressBar } from "./colecta";
import { Share } from "./compartir";
import { CollectionForm } from "./formulario-colecta";

export interface Resumen {
  network: Red;
  collection: ColectaDto;
  contributions: AporteDto[];
}

/** Vista de quien organiza. */
export function ManageCollection({ id }: { id: string }) {
  const router = useRouter();
  const request = useApi();
  const { datos, error, cargando, reload } = useQuery<Resumen>(
    `/api/collections/${id}/summary`,
  );
  const [editing, setEditing] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  // Los pagos llegan desde otros dispositivos.
  useEffect(() => {
    if (cargando || editing) return;
    const reloj = setTimeout(reload, 15_000);
    return () => clearTimeout(reloj);
  }, [cargando, editing, reload]);

  if (!datos) {
    return error ? <Notice retry={reload}>{error}</Notice> : <Loading />;
  }
  const c = datos.collection;
  if (!c.isOwner) {
    return (
      <Notice tipo="aviso">
        This collection is not yours.{" "}
        <Link className="link" href={`/c/${c.slug}`}>
          View the public page
        </Link>
      </Notice>
    );
  }

  async function runAction(texto: string, action: () => Promise<unknown>) {
    if (!window.confirm(texto)) return;
    setFailure(null);
    try {
      await action();
    } catch (e) {
      setFailure(getErrorMessage(e));
    }
  }

  const porPersona = new Map<string, number>();
  for (const a of datos.contributions) {
    const quien = a.payerWallet ?? a.id;
    porPersona.set(quien, (porPersona.get(quien) ?? 0) + (a.outputUsdc ?? 0));
  }

  return (
    <div className="max-w-3xl">
      <Link href="/colectas" className="btn btn-ghost btn-sm mb-6 -ml-3">
        <ArrowLeft size={18} strokeWidth={1.5} />
        My collections
      </Link>
      <header className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-3xl font-semibold break-words">{c.title}</h1>
          <p className="mt-1 text-sm break-words opacity-70">{c.description}</p>
        </div>
        <StatusBadge estado={c.status} />
      </header>

      {error && <Notice retry={reload}>{error}</Notice>}
      {failure && <Notice>{failure}</Notice>}

      <div className="rounded-2xl border border-base-300 p-6">
        <ProgressBar colecta={c} />
        <p className="mt-4 text-xs opacity-70">
          {countParticipants(c.participants)} · until {formatDate(c.deadline)}
        </p>
        <p className="text-xs break-all opacity-70">
          Recipient: <span className="font-mono">{c.organizerWallet}</span>
        </p>
      </div>

      <div className="mt-6">
        <Share
          url={`${window.location.origin}/c/${c.slug}`}
          titulo={c.title}
          colectaId={c.id}
          payUrl={c.payUrl}
          share={c.shareUsdc}
        />
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <Link href={`/c/${c.slug}`} className="btn btn-ghost">
          <ExternalLink size={18} strokeWidth={1.5} />
          Public page
        </Link>
        {c.status !== "CLOSED" && (
          <>
            <button
              type="button"
              className="btn btn-ghost"
              aria-expanded={editing}
              onClick={() => setEditing((v) => !v)}
            >
              <Pencil size={18} strokeWidth={1.5} />
              Edit
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() =>
                runAction(
                  "Close this collection? It will take no more contributions and cannot be reopened.",
                  async () => {
                    await request(`/api/collections/${c.id}`, {
                      method: "PATCH",
                      body: { closed: true },
                    });
                    setEditing(false);
                    reload();
                  },
                )
              }
            >
              <Lock size={18} strokeWidth={1.5} />
              Close collection
            </button>
          </>
        )}
        <button
          type="button"
          className="btn btn-ghost text-error"
          onClick={() =>
            runAction("Delete this collection permanently?", async () => {
              await request(`/api/collections/${c.id}`, { method: "DELETE" });
              router.push("/colectas");
            })
          }
        >
          <Trash2 size={18} strokeWidth={1.5} />
          Delete
        </button>
      </div>

      {editing && (
        <div className="mt-6">
          <CollectionForm
            colecta={c}
            onSave={() => {
              setEditing(false);
              reload();
            }}
          >
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setEditing(false)}
            >
              Cancel
            </button>
          </CollectionForm>
        </div>
      )}

      <section className="mt-12">
        <h2 className="mb-3 text-xl font-semibold">
          Participants ({porPersona.size})
        </h2>
        {porPersona.size === 0 ? (
          <EmptyState>No participants yet</EmptyState>
        ) : (
          <ul className="divide-y divide-base-300 text-sm">
            {[...porPersona].map(([quien, total]) => (
              <li key={quien} className="flex justify-between py-2">
                <span className="font-mono">{shorten(quien)}</span>
                <span className="font-semibold">{formatUsd(total)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-12">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-xl font-semibold">Contributions</h2>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={reload}
            disabled={cargando}
          >
            <RefreshCw size={18} strokeWidth={1.5} className={cargando ? "animate-spin" : ""} />
            Refresh
          </button>
        </div>
        {datos.contributions.length === 0 ? (
          <EmptyState>No contributions yet</EmptyState>
        ) : (
          <ContributionList aportes={datos.contributions} />
        )}
      </section>
    </div>
  );
}
