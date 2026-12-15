"use client";

// Enlaces de la versión anterior: la colecta viajaba entera en la URL.
import { useMemo, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { Notice } from "@/components/aviso";
import { ImportCollections } from "@/components/importar";
import { PageLayout } from "@/components/pagina";
import type { ColectaLocal } from "@/lib/local";

function decode(texto: string): ColectaLocal | null {
  try {
    const binario = atob(texto.replaceAll("-", "+").replaceAll("_", "/"));
    const bytes = Uint8Array.from(binario, (c) => c.charCodeAt(0));
    const [id, nombre, descripcion, objetivo, fechaLimite, organizador] =
      JSON.parse(new TextDecoder().decode(bytes));
    return typeof nombre === "string" && Number.isSafeInteger(objetivo)
      ? { id, nombre, descripcion, objetivo, fechaLimite, organizador }
      : null;
  } catch {
    return null;
  }
}

const subscribe = (notify: () => void) => {
  window.addEventListener("hashchange", notify);
  return () => window.removeEventListener("hashchange", notify);
};

export default function LegacyLink() {
  return (
    <PageLayout activo="colectas">
      <Content />
    </PageLayout>
  );
}

function Content() {
  const router = useRouter();
  const hash = useSyncExternalStore(
    subscribe,
    () => window.location.hash.slice(1),
    () => "",
  );
  const local = useMemo(() => decode(hash), [hash]);

  return (
    <div className="max-w-2xl">
      <h1 className="mb-4 text-3xl font-semibold">Old link</h1>
      <Notice tipo="aviso">
        This link is from the previous version and no longer takes payments. If the collection is yours, import it and share its new link. If not, ask the organizer for it.
      </Notice>
      {local && (
        <ul>
          <ImportCollections
            local={local}
            onImport={(c) => router.push(`/colectas/${c.id}`)}
          />
        </ul>
      )}
    </div>
  );
}
