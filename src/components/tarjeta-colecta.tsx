import Link from "next/link";
import { Clock, Users } from "lucide-react";
import {
  formatoUsd,
  resumen,
  rutaDeColecta,
  type Colecta,
} from "@/lib/colecta";
import type { Aporte } from "@/lib/solana";

export function Insignia({ estado }: { estado: string }) {
  const color = estado === "Finalizada" ? "badge-neutral" : "badge-success";
  return <span className={`badge badge-outline ${color}`}>{estado}</span>;
}

export function TarjetaColecta({
  colecta,
  aportes,
}: {
  colecta: Colecta;
  /** `undefined` mientras se cargan o si la lectura falló. */
  aportes?: Aporte[];
}) {
  const datos = resumen(colecta, aportes ?? []);

  return (
    <Link
      href={rutaDeColecta(colecta)}
      className="block rounded-2xl border border-base-300 bg-base-100 p-6 transition hover:border-primary"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h4 className="truncate text-lg font-bold">{colecta.nombre}</h4>
          <p className="mt-1 line-clamp-2 text-sm opacity-60">
            {colecta.descripcion}
          </p>
        </div>
        {aportes && <Insignia estado={datos.estado} />}
      </div>

      <div className="mt-7 flex items-end justify-between">
        <div>
          <p className="text-2xl font-bold">
            {aportes ? formatoUsd(datos.recaudado) : "—"}
          </p>
          <p className="text-xs opacity-60">
            de {formatoUsd(colecta.objetivo)} USDC
          </p>
        </div>
        {aportes && (
          <span className="font-bold text-primary">{datos.progreso}%</span>
        )}
      </div>

      <progress
        className="progress progress-primary mt-4 w-full"
        value={Math.min(datos.progreso, 100)}
        max="100"
      />

      <div className="mt-5 flex justify-between text-sm opacity-60">
        <span className="flex items-center gap-2">
          <Users size={15} />
          {aportes ? datos.participantes : "—"} participantes
        </span>
        <span className="flex items-center gap-2">
          <Clock size={15} />
          Hasta {colecta.fechaLimite}
        </span>
      </div>
    </Link>
  );
}
