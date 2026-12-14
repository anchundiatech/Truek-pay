import Link from "next/link";
import { Clock, ExternalLink, Users } from "lucide-react";
import { shorten, fromUnits, formatUsd } from "@/lib/montos";
import type { AporteDto, ColectaDto, Estado, EstadoAporte } from "@/lib/tipos";

const estados: Record<Estado, [string, string]> = {
  ACTIVE: ["Activa", "badge-success"],
  COMPLETED: ["Meta cumplida", "badge-success"],
  EXPIRED: ["Finalizada", "badge-warning"],
  CLOSED: ["Cerrada", "badge-neutral"],
};
const estadosAporte: Record<EstadoAporte, [string, string]> = {
  PENDING: ["Pendiente", "badge-warning"],
  CONFIRMED: ["Confirmado", "badge-success"],
  FAILED: ["No se completó", "badge-error"],
};

const Tag = ([texto, color]: [string, string]) => (
  <span className={`badge badge-outline whitespace-nowrap ${color}`}>
    {texto}
  </span>
);
export const StatusBadge = ({ estado }: { estado: Estado }) =>
  Tag(estados[estado]);

export const getPercentage = (c: Pick<ColectaDto, "totalUsdc" | "goalUsd">) =>
  Math.floor((c.totalUsdc / c.goalUsd) * 100);

export const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString("es", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "America/Bogota",
  });

export function ProgressBar({ colecta }: { colecta: ColectaDto }) {
  const avance = getPercentage(colecta);
  return (
    <div>
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-3xl font-bold">{formatUsd(colecta.totalUsdc)}</p>
          <p className="text-xs opacity-60">
            de {formatUsd(colecta.goalUsd)} en USDC
          </p>
        </div>
        <span className="font-bold text-primary">{avance}%</span>
      </div>
      <progress
        aria-label="Avance de la colecta"
        className="progress progress-primary mt-4 w-full"
        value={Math.min(avance, 100)}
        max="100"
      />
    </div>
  );
}

export function CollectionCard({ colecta }: { colecta: ColectaDto }) {
  return (
    <Link
      href={`/colectas/${colecta.id}`}
      className="block rounded-2xl border border-base-300 bg-base-100 p-6 transition hover:border-primary"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h4 className="truncate text-lg font-bold">{colecta.title}</h4>
          <p className="mt-1 line-clamp-2 text-sm opacity-60">
            {colecta.description}
          </p>
        </div>
        <StatusBadge estado={colecta.status} />
      </div>
      <div className="mt-6">
        <ProgressBar colecta={colecta} />
      </div>
      <div className="mt-5 flex flex-wrap justify-between gap-2 text-sm opacity-60">
        <span className="flex items-center gap-2">
          <Users size={15} />
          {colecta.participants} participantes
        </span>
        <span className="flex items-center gap-2">
          <Clock size={15} />
          Hasta {formatDate(colecta.deadline)}
        </span>
      </div>
    </Link>
  );
}

export const getExplorerUrl = (a: Pick<AporteDto, "transactionSignature" | "network">) =>
  `https://explorer.solana.com/tx/${a.transactionSignature}${
    a.network === "devnet" ? "?cluster=devnet" : ""
  }`;

const formatPaid = (a: AporteDto) =>
  `${fromUnits(a.inputAmount, a.inputToken === "SOL" ? 9 : 6)} ${a.inputToken}`;

/** `privado` muestra el estado, la colecta y la firma (historial propio). */
export function ContributionList({
  aportes,
  privado = false,
}: {
  aportes: AporteDto[];
  privado?: boolean;
}) {
  return (
    <ul className="divide-y divide-base-300">
      {aportes.map((a) => (
        <li
          key={a.id}
          className="flex flex-wrap items-start justify-between gap-3 py-4 text-sm"
        >
          <div className="min-w-0">
            {privado ? (
              <Link href={`/c/${a.collection.slug}`} className="link font-semibold">
                {a.collection.title}
              </Link>
            ) : (
              <p className="font-semibold">
                {a.contributorName ??
                  (a.payerWallet ? shorten(a.payerWallet) : "Participante")}
              </p>
            )}
            <p className="text-xs opacity-60" suppressHydrationWarning>
              {new Date(a.createdAt).toLocaleString("es")} · {formatPaid(a)}
            </p>
            {a.transactionSignature && (
              <a
                className="link mt-1 inline-flex items-center gap-1 text-xs opacity-60"
                href={getExplorerUrl(a)}
                target="_blank"
                rel="noreferrer"
              >
                {privado ? shorten(a.transactionSignature) : "Ver comprobante"}
                <ExternalLink size={12} />
              </a>
            )}
            {privado && a.failureReason && (
              <p className="text-xs text-error">{a.failureReason}</p>
            )}
          </div>
          <div className="text-right">
            <p className="font-bold">
              {a.outputUsdc === null
                ? "—"
                : `${formatUsd(a.outputUsdc)} USDC`}
            </p>
            {privado && Tag(estadosAporte[a.status])}
          </div>
        </li>
      ))}
    </ul>
  );
}
