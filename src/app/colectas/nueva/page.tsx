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
        <ArrowLeft size={18} strokeWidth={1.5} />
        Back
      </Link>
      <header className="mb-8">
        <h1 className="text-3xl font-semibold">New collection</h1>
        <p className="mt-1 text-sm opacity-70">
          Fill in the details and share it with your friends
        </p>
      </header>
      <CollectionForm
        wallet={datos?.walletAddress}
        onSave={(c) => router.push(`/colectas/${c.id}`)}
      >
        <Link href="/colectas" className="btn btn-ghost">
          Cancel
        </Link>
      </CollectionForm>
    </>
  );
}
