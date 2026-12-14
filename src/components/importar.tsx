"use client";

import { useState } from "react";
import { getErrorMessage, useApi } from "@/lib/api";
import { removeLocalCollection, type ColectaLocal } from "@/lib/local";
import { fromUnits, formatUsd } from "@/lib/montos";
import type { ColectaDto } from "@/lib/tipos";

/** Pasa a la base de datos una colecta de la versión anterior. */
export function ImportCollections({
  local,
  onImport,
}: {
  local: ColectaLocal;
  onImport: (c: ColectaDto) => void;
}) {
  const request = useApi();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function importCollection() {
    setBusy(true);
    setError(null);
    try {
      const colecta = await request<ColectaDto>("/api/collections/import", {
        method: "POST",
        body: {
          legacyReference: local.id,
          title: local.nombre,
          description: local.descripcion,
          goalUsd: fromUnits(local.objetivo),
          deadline: new Date(`${local.fechaLimite}T23:59:59`).toISOString(),
          organizerWallet: local.organizador,
        },
      });
      removeLocalCollection(local.id);
      onImport(colecta);
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-semibold">{local.nombre}</p>
          <p className="text-xs break-all opacity-60">
            {formatUsd(local.objetivo)} · recibe {local.organizador}
          </p>
        </div>
        <button
          type="button"
          className="btn btn-sm rounded-xl"
          onClick={importCollection}
          disabled={busy}
        >
          Importar
        </button>
      </div>
      {error && <p className="mt-1 text-sm text-error">{error}</p>}
    </li>
  );
}
