"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Connection, PublicKey } from "@solana/web3.js";
import {
  ArrowLeft,
  Bookmark,
  Copy,
  RefreshCw,
  Send,
  Trash2,
} from "lucide-react";
import { AvisoError } from "@/components/aviso-error";
import { Pagina } from "@/components/pagina";
import { Insignia } from "@/components/tarjeta-colecta";
import {
  acortar,
  decodificarColecta,
  formatoUsd,
  resumen,
  type Colecta,
} from "@/lib/colecta";
import { aUnidades, crearTransaccionDeAporte } from "@/lib/solana";
import { guardarColecta, quitarColecta, useColectas, useRpc } from "@/lib/store";
import { useAportes } from "@/lib/use-aportes";
import {
  conectarWallet,
  firmar,
  mensajeDeError,
  useWallet,
} from "@/lib/wallet";

function suscribirAlHash(avisar: () => void) {
  window.addEventListener("hashchange", avisar);
  return () => window.removeEventListener("hashchange", avisar);
}

export default function VerColecta() {
  const hash = useSyncExternalStore(
    suscribirAlHash,
    () => window.location.hash.slice(1),
    () => null,
  );
  const colecta = useMemo(
    () => (hash ? decodificarColecta(hash) : null),
    [hash],
  );

  return (
    <Pagina activo="colectas">
      <Link href="/colectas" className="btn btn-ghost btn-sm mb-6 -ml-3">
        <ArrowLeft size={16} />
        Mis colectas
      </Link>

      {colecta ? (
        <Detalle key={colecta.id} colecta={colecta} />
      ) : (
        hash !== null && (
          <AvisoError mensaje="Este enlace de colecta está incompleto o no es válido." />
        )
      )}
    </Pagina>
  );
}

function Detalle({ colecta }: { colecta: Colecta }) {
  const router = useRouter();
  const rpc = useRpc();
  const wallet = useWallet();
  const guardadas = useColectas();
  const { datos, error, cargando, recargar } = useAportes([colecta]);
  const [monto, setMonto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<{
    tipo: "error" | "ok" | "info";
    texto: string;
  } | null>(null);

  const aportes = datos[colecta.id];
  const info = resumen(colecta, aportes ?? []);
  const guardada = guardadas?.some((c) => c.id === colecta.id);
  const soyOrganizador = wallet === colecta.organizador;

  async function copiar() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setAviso({ tipo: "ok", texto: "Enlace copiado." });
    } catch {
      setAviso({
        tipo: "error",
        texto: "No se pudo copiar. Copia la dirección de la barra del navegador.",
      });
    }
  }

  async function aportar(evento: React.SubmitEvent) {
    evento.preventDefault();
    const unidades = aUnidades(monto);
    if (!unidades) {
      return setAviso({ tipo: "error", texto: "Escribe un monto válido." });
    }
    setEnviando(true);
    setAviso(null);
    let firma: string | null = null;
    try {
      if (!wallet) throw new Error("Conecta tu wallet primero.");
      const conexion = new Connection(rpc, "confirmed");
      const { transaccion, blockhash, lastValidBlockHeight } =
        await crearTransaccionDeAporte(conexion, {
          de: new PublicKey(wallet),
          para: new PublicKey(colecta.organizador),
          referencia: new PublicKey(colecta.id),
          monto: unidades,
        });
      const firmada = await firmar(transaccion);
      firma = await conexion.sendRawTransaction(firmada.serialize());
      setAviso({ tipo: "info", texto: "Enviado. Esperando confirmación…" });
      const { value } = await conexion.confirmTransaction(
        { signature: firma, blockhash, lastValidBlockHeight },
        "confirmed",
      );
      if (value.err) {
        firma = null;
        throw new Error("La red rechazó la transacción.");
      }
      setMonto("");
      setAviso({ tipo: "ok", texto: "¡Gracias! Tu aporte está confirmado." });
      recargar();
    } catch (e) {
      const texto = mensajeDeError(e);
      setAviso({
        tipo: "error",
        texto: firma
          ? `No pudimos confirmar el envío (${texto}). Antes de repetirlo, revisa la transacción ${firma} en el explorador.`
          : /insufficient|no record of a prior credit|AccountNotFound|invalid account data/i.test(
                texto,
              )
            ? "Saldo insuficiente: necesitas USDC de devnet y algo de SOL para la comisión."
            : texto,
      });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="max-w-3xl">
      <header className="mb-8 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-3xl font-bold break-words">{colecta.nombre}</h2>
          <p className="mt-1 text-sm break-words opacity-60">
            {colecta.descripcion}
          </p>
        </div>
        {aportes && <Insignia estado={info.estado} />}
      </header>

      {error && <AvisoError mensaje={error} reintentar={recargar} />}

      <div className="rounded-2xl border border-base-300 p-6">
        <div className="flex items-end justify-between">
          <div>
            <p className="text-3xl font-bold">
              {aportes ? formatoUsd(info.recaudado) : "—"}
            </p>
            <p className="text-xs opacity-60">
              de {formatoUsd(colecta.objetivo)} USDC · hasta{" "}
              {colecta.fechaLimite}
            </p>
          </div>
          {aportes && (
            <span className="font-bold text-primary">{info.progreso}%</span>
          )}
        </div>
        <progress
          className="progress progress-primary mt-4 w-full"
          value={Math.min(info.progreso, 100)}
          max="100"
        />
        <p className="mt-4 text-xs break-all opacity-60">
          Recibe: <span className="font-mono">{colecta.organizador}</span>
          {soyOrganizador && " (tú)"}
        </p>
      </div>

      <div className="mt-4 flex flex-wrap gap-3">
        <button type="button" className="btn rounded-xl" onClick={copiar}>
          <Copy size={17} />
          Copiar enlace
        </button>
        {guardada ? (
          <button
            type="button"
            className="btn btn-ghost rounded-xl"
            onClick={() => {
              if (
                window.confirm(
                  "¿Quitar de tu lista? Guarda antes el enlace si quieres volver a verla.",
                )
              ) {
                quitarColecta(colecta.id);
                router.push("/colectas");
              }
            }}
          >
            <Trash2 size={17} />
            Quitar de mi lista
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-ghost rounded-xl"
            onClick={() => guardarColecta(colecta)}
          >
            <Bookmark size={17} />
            Guardar en mi lista
          </button>
        )}
      </div>

      {aviso && (
        <div
          role="status"
          className={`alert alert-soft mt-6 rounded-xl break-all ${
            aviso.tipo === "error"
              ? "alert-error"
              : aviso.tipo === "ok"
                ? "alert-success"
                : "alert-info"
          }`}
        >
          {aviso.texto}
        </div>
      )}

      <div className="mt-8">
        <h3 className="mb-3 text-xl font-bold">Aportar</h3>
        {info.vencida ? (
          <p className="text-sm opacity-60">Esta colecta ya terminó.</p>
        ) : !wallet ? (
          <button
            type="button"
            className="btn btn-primary rounded-xl"
            onClick={() =>
              conectarWallet().catch((e) =>
                setAviso({ tipo: "error", texto: mensajeDeError(e) }),
              )
            }
          >
            Conectar wallet
          </button>
        ) : soyOrganizador ? (
          <p className="text-sm opacity-60">
            Esta es tu colecta. Comparte el enlace para recibir aportes.
          </p>
        ) : (
          <form onSubmit={aportar} className="flex flex-wrap gap-3">
            <label className="input rounded-xl">
              <span className="opacity-60">$</span>
              <input
                type="number"
                required
                min="0.01"
                step="0.01"
                inputMode="decimal"
                aria-label="Monto en USDC"
                placeholder="10.00"
                value={monto}
                onChange={(e) => setMonto(e.target.value)}
              />
              <span className="text-xs font-semibold opacity-60">USDC</span>
            </label>
            <button
              type="submit"
              className="btn btn-primary rounded-xl"
              disabled={enviando}
            >
              {enviando ? (
                <span className="loading loading-spinner loading-sm" />
              ) : (
                <Send size={17} />
              )}
              Aportar
            </button>
          </form>
        )}
      </div>

      <div className="mt-10">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-xl font-bold">
            Aportes {aportes && `(${aportes.length})`}
          </h3>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={recargar}
            disabled={cargando}
          >
            <RefreshCw size={15} className={cargando ? "animate-spin" : ""} />
            Actualizar
          </button>
        </div>

        {aportes?.length === 0 && (
          <p className="text-sm opacity-60">Todavía no hay aportes.</p>
        )}

        <ul className="divide-y divide-base-300">
          {aportes?.map((a) => (
            <li
              key={a.firma}
              className="flex items-center justify-between gap-3 py-3 text-sm"
            >
              <div>
                <p className="font-mono">{acortar(a.de)}</p>
                <a
                  className="link text-xs opacity-60"
                  href={`https://explorer.solana.com/tx/${a.firma}?cluster=devnet`}
                  target="_blank"
                  rel="noreferrer"
                >
                  {a.fecha
                    ? new Date(a.fecha * 1000).toLocaleString("es")
                    : "Ver transacción"}
                </a>
              </div>
              <span className="font-bold">{formatoUsd(a.monto)}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
