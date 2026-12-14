"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { CollectionForm } from "@/components/formulario-colecta";
import { PageLayout } from "@/components/pagina";
import { useQuery } from "@/lib/api";
import type { PerfilDto } from "@/lib/tipos";

export default function NewCollectionPage() {
  return (
    <PageLayout activo="colectas">
      <Content />
    </PageLayout>
  );
}

function Content() {
  const router = useRouter();
  const { datos } = useQuery<PerfilDto>("/api/me");

  return (
    <>
      <Link href="/colectas" className="btn btn-ghost btn-sm mb-6 -ml-3">
        <ArrowLeft size={16} />
        Volver
      </Link>
      <header className="mb-8">
        <h1 className="text-3xl font-bold">Crear nueva colecta</h1>
        <p className="mt-1 text-sm opacity-60">
          Completa los datos y comparte la colecta con tus amigos.
        </p>
      </header>
      <CollectionForm
        wallet={datos?.walletAddress}
        onSave={(c) => router.push(`/colectas/${c.id}`)}
      >
        <Link href="/colectas" className="btn btn-ghost rounded-xl">
          Cancelar
        </Link>
      </CollectionForm>
    </>
  );
}
