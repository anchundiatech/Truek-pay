"use client";

import Link from "next/link";
import { Plus } from "lucide-react";
import { Notice, Loading, EmptyState } from "@/components/aviso";
import { CollectionCard } from "@/components/colecta";
import { ImportCollections } from "@/components/importar";
import { PageLayout } from "@/components/pagina";
import { useQuery } from "@/lib/api";
import { useLocalCollections } from "@/lib/local";
import type { ColectaDto } from "@/lib/tipos";

export default function MyCollectionsPage() {
  return (
    <PageLayout activo="colectas">
      <Content />
    </PageLayout>
  );
}

function Content() {
  const { datos, error, cargando, reload } =
    useQuery<ColectaDto[]>("/api/collections");
  const locales = useLocalCollections();

  return (
    <>
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-semibold">My collections</h1>
        <Link href="/colectas/nueva" className="btn btn-primary">
          <Plus size={18} strokeWidth={1.5} />
          Create collection
        </Link>
      </header>

      {locales.length > 0 && (
        <div className="mb-8 rounded-2xl border border-base-300 p-6">
          <h2 className="font-semibold">Collections saved in this browser</h2>
          <p className="text-sm opacity-70">
            They come from the previous version. Import yours to keep them. Old payments do not count toward the total.
          </p>
          <ul className="divide-y divide-base-300">
            {locales.map((l) => (
              <ImportCollections key={l.id} local={l} onImport={reload} />
            ))}
          </ul>
        </div>
      )}

      {error && <Notice retry={reload}>{error}</Notice>}
      {!datos && cargando && <Loading />}
      {datos?.length === 0 && <EmptyState jar>You have no collections yet</EmptyState>}
      <div className="grid gap-5 lg:grid-cols-2">
        {datos?.map((c) => (
          <CollectionCard key={c.id} colecta={c} />
        ))}
      </div>
    </>
  );
}
