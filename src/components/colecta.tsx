import Link from "next/link";
import { Clock, ExternalLink, Users } from "lucide-react";
import { shorten, fromUnits, formatUsd } from "@/lib/montos";
import type { AporteDto, ColectaDto, Estado, EstadoAporte } from "@/lib/tipos";

const estados: Record<Estado, [string, string]> = {
  ACTIVE: ["Active", "bg-success"],
  COMPLETED: ["Goal reached", "bg-success"],
  EXPIRED: ["Ended", "bg-warning"],
  CLOSED: ["Closed", "bg-neutral"],
};
const estadosAporte: Record<EstadoAporte, [string, string]> = {
  PENDING: ["Pending", "bg-warning"],
  CONFIRMED: ["Confirmed", "bg-success"],
  FAILED: ["Not completed", "bg-error"],
};

const Tag = ([texto, color]: [string, string]) => (
  <span className="inline-flex items-center gap-2 text-sm whitespace-nowrap">
    <span aria-hidden="true" className={`size-2 rounded-full ${color}`} />
    {texto}
  </span>
);
export const StatusBadge = ({ estado }: { estado: Estado }) =>
  Tag(estados[estado]);

/** Con dos decimales y sin redondear hacia arriba: no llega a 100 antes de tiempo. */
export const getPercentage = (c: Pick<ColectaDto, "totalUsdc" | "goalUsd">) =>
  Math.floor((c.totalUsdc * 10_000) / c.goalUsd) / 100;

/** Con coma decimal: 22,89%. */
export const formatPercentage = (valor: number) =>
  `${valor.toLocaleString("es-CO", { maximumFractionDigits: 2 })}%`;

export const countParticipants = (n: number) =>
  `${n} ${n === 1 ? "participant" : "participants"}`;

export const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", {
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
          <p className="text-3xl font-semibold">{formatUsd(colecta.totalUsdc)}</p>
          <p className="text-xs opacity-70">
            of {formatUsd(colecta.goalUsd)} in USDC
          </p>
        </div>
        <span className="text-sm font-medium">{formatPercentage(avance)}</span>
      </div>
      <progress
        aria-label="Collection progress"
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
      className="block rounded-2xl border border-base-300 bg-base-100 p-6 transition-colors hover:border-base-content/30"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h4 className="truncate text-lg font-semibold">{colecta.title}</h4>
          <p className="mt-1 line-clamp-2 text-sm opacity-70">
            {colecta.description}
          </p>
        </div>
        <StatusBadge estado={colecta.status} />
      </div>
      <div className="mt-6">
        <ProgressBar colecta={colecta} />
      </div>
      <div className="mt-5 flex flex-wrap justify-between gap-2 text-sm opacity-70">
        <span className="flex items-center gap-2">
          <Users size={18} strokeWidth={1.5} />
          {countParticipants(colecta.participants)}
        </span>
        <span className="flex items-center gap-2">
          <Clock size={18} strokeWidth={1.5} />
          Until {formatDate(colecta.deadline)}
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
                  (a.payerWallet ? shorten(a.payerWallet) : "Participant")}
              </p>
            )}
            <p className="text-xs opacity-70" suppressHydrationWarning>
              {new Date(a.createdAt).toLocaleString("en-US", {
                dateStyle: "medium",
                timeStyle: "short",
              })} · {formatPaid(a)}
            </p>
            {a.transactionSignature && (
              <a
                className="link mt-1 inline-flex items-center gap-1 text-xs opacity-70"
                href={getExplorerUrl(a)}
                target="_blank"
                rel="noreferrer"
              >
                {privado ? shorten(a.transactionSignature) : "View receipt"}
                <ExternalLink size={16} strokeWidth={1.5} />
              </a>
            )}
            {privado && a.failureReason && (
              <p className="text-xs text-error">{a.failureReason}</p>
            )}
          </div>
          <div className="text-right">
            <p className="font-semibold">
              {a.outputUsdc === null
                ? "—"
                : `${(a.outputUsdc / 1e6).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USDC`}
            </p>
            {privado && Tag(estadosAporte[a.status])}
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Cuánto le toca a cada persona; nada si la colecta no se reparte. */
export function ShareSummary({ colecta }: { colecta: ColectaDto }) {
  if (!colecta.shareUsdc) return null;
  return (
    <p className="mt-2 text-sm">
      <span className="font-semibold">{colecta.shareUsdc} USDC each</span>
      <span className="opacity-70">
        {" "}
        · split between {colecta.splitCount}
      </span>
    </p>
  );
}
