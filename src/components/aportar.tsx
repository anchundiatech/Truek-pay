"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Send } from "lucide-react";
import { getErrorMessage, useApi, useQuery } from "@/lib/api";
import { useSession } from "@/lib/auth/cliente";
import { fromUnits, formatUsd } from "@/lib/montos";
import type {
  AporteDto,
  AportePreparado,
  Cotizacion,
  PerfilDto,
  TokenAporte,
} from "@/lib/tipos";
import { Notice } from "./aviso";
import { QrCodeImage } from "./codigo-qr";
import { getExplorerUrl } from "./colecta";

const ESPERA_MS = 4000;

export function ContributeForm({
  colectaId,
  slug,
  onConfirm,
}: {
  colectaId: string;
  slug: string;
  onConfirm: () => void;
}) {
  const sesion = useSession();
  const request = useApi();
  const perfil = useQuery<PerfilDto>(sesion.autenticado ? "/api/me" : null);
  const [token, setToken] = useState<TokenAporte>("USDC");
  const [amount, setAmount] = useState("");
  const [quote, setQuote] = useState<Cotizacion | null>(null);
  const [tracking, setTracking] = useState<{
    id: string;
    payUrl: string | null;
  } | null>(null);
  const [contribution, setContribution] = useState<AporteDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const avisar = useRef(onConfirm);
  useEffect(() => {
    avisar.current = onConfirm;
  }, [onConfirm]);

  // Mientras no haya veredicto del servidor, se vuelve a preguntar.
  const pendiente = tracking && (!contribution || contribution.status === "PENDING");
  useEffect(() => {
    if (!pendiente) return;
    let vigente = true;
    const reloj = setTimeout(async () => {
      try {
        const actual = await request<AporteDto>("/api/contributions/confirm", {
          method: "POST",
          body: { contributionId: tracking.id },
        });
        if (!vigente) return;
        setContribution(actual);
        if (actual.status === "CONFIRMED") avisar.current();
      } catch {
        if (vigente) setContribution((a) => (a ? { ...a } : a));
      }
    }, ESPERA_MS);
    return () => {
      vigente = false;
      clearTimeout(reloj);
    };
  }, [pendiente, tracking, contribution, request]);

  if (!sesion.listo) return <span className="loading loading-spinner" />;
  if (!sesion.autenticado) {
    return (
      <Link
        href={`/login?next=${encodeURIComponent(`/c/${slug}#aportar`)}`}
        className="btn btn-primary rounded-xl"
      >
        Inicia sesión para aportar
      </Link>
    );
  }

  const reset = () => {
    setTracking(null);
    setContribution(null);
    setQuote(null);
    setError(null);
  };
  const pedido = { collectionId: colectaId, token, amount };

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const fetchQuote = (evento: React.SubmitEvent) => {
    evento.preventDefault();
    void run(async () => {
      setQuote(
        await request<Cotizacion>("/api/contributions/quote", {
          method: "POST",
          body: pedido,
        }),
      );
    });
  };

  const pay = (method: "wallet" | "qr") =>
    run(async () => {
      const preparado = await request<AportePreparado>("/api/contributions", {
        method: "POST",
        body: { ...pedido, method },
      });
      if (preparado.payUrl) {
        setTracking({
          id: preparado.contributionId,
          payUrl: preparado.payUrl,
        });
        return;
      }
      const mia = perfil.datos?.walletAddress ??
        (await request<PerfilDto>("/api/me")).walletAddress;
      const firmada = await sesion.signWithWallet(
        preparado.transaction!,
        mia!,
        preparado.network,
      );
      setTracking({ id: preparado.contributionId, payUrl: null });
      // El servidor transmite y verifica; aquí no se da nada por hecho.
      setContribution(
        await request<AporteDto>("/api/contributions/confirm", {
          method: "POST",
          body: {
            contributionId: preparado.contributionId,
            signedTransaction: firmada,
          },
        }).then((a) => {
          if (a.status === "CONFIRMED") avisar.current();
          return a;
        }),
      );
    });

  if (tracking) {
    return (
      <div>
        {contribution?.status === "CONFIRMED" ? (
          <Notice tipo="ok">
            ¡Gracias! Verificamos tu aporte: llegaron{" "}
            {formatUsd(contribution.outputUsdc!)} USDC a la colecta.{" "}
            <a
              className="link"
              href={getExplorerUrl(contribution)}
              target="_blank"
              rel="noreferrer"
            >
              Ver comprobante
            </a>
          </Notice>
        ) : contribution?.status === "FAILED" ? (
          <Notice>
            El aporte no se completó. {contribution.failureReason}
          </Notice>
        ) : (
          <Notice tipo="info">
            {tracking.payUrl
              ? "Esperando tu pago. Puedes dejar esta página abierta."
              : "Verificando tu aporte. Todavía no está confirmado."}
          </Notice>
        )}
        {error && <Notice>{error}</Notice>}
        {tracking.payUrl && contribution?.status !== "CONFIRMED" && (
          <div className="mb-4 text-center">
            <p className="text-sm opacity-70">
              Escanea con la wallet de tu móvil.
            </p>
            <QrCodeImage valor={tracking.payUrl} titulo="QR de pago" />
            <a className="btn btn-ghost btn-sm mt-2" href={tracking.payUrl}>
              Abrir en mi wallet
            </a>
          </div>
        )}
        <button type="button" className="btn rounded-xl" onClick={reset}>
          Hacer otro aporte
        </button>
      </div>
    );
  }

  return (
    <div>
      {error && <Notice>{error}</Notice>}
      <form onSubmit={fetchQuote} className="space-y-4">
        <div role="group" aria-label="Moneda" className="join">
          {(["USDC", "SOL"] as const).map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={token === t}
              className={`btn join-item ${token === t ? "btn-primary" : ""}`}
              onClick={() => {
                setToken(t);
                setQuote(null);
              }}
            >
              {t}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-3">
          <label className="input rounded-xl">
            <input
              type="number"
              required
              min={token === "SOL" ? "0.001" : "0.01"}
              step={token === "SOL" ? "0.001" : "0.01"}
              inputMode="decimal"
              aria-label="Cantidad"
              placeholder={token === "SOL" ? "0.1" : "10.00"}
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                setQuote(null);
              }}
            />
            <span className="text-xs font-semibold opacity-60">{token}</span>
          </label>
          <button
            type="submit"
            className="btn rounded-xl"
            disabled={busy}
          >
            Ver resumen
          </button>
        </div>
      </form>

      {quote && (
        <div className="mt-5 rounded-xl border border-base-300 p-4 text-sm">
          <dl className="space-y-2">
            <Row nombre="Aportas">
              {fromUnits(
                quote.inputAmount,
                quote.token === "SOL" ? 9 : 6,
              )}{" "}
              {quote.token}
            </Row>
            {quote.price && (
              <>
                <Row nombre="Precio de SOL (CoinGecko)">
                  {formatUsd(Math.round(quote.price.usd * 1e6))} ·{" "}
                  {new Date(quote.price.fetchedAt).toLocaleTimeString("es")}
                </Row>
                <Row nombre="Equivalencia estimada">
                  {formatUsd(quote.estimatedUsd)}
                </Row>
              </>
            )}
            <Row nombre="Llega a la colecta (estimado)">
              {formatUsd(quote.estimatedUsdc)} USDC
            </Row>
            {quote.token === "SOL" && quote.available && (
              <Row nombre="Mínimo garantizado">
                {formatUsd(quote.minOutputUsdc)} USDC
              </Row>
            )}
            <Row nombre="Recibe">
              <span className="font-mono text-xs break-all">
                {quote.destination}
              </span>
            </Row>
          </dl>
          {quote.price && (
            <p className="mt-3 text-xs opacity-60">
              El precio es una referencia de mercado; el resultado del cambio
              puede variar.
            </p>
          )}
          {quote.available ? (
            <div className="mt-4 flex flex-wrap gap-3">
              <button
                type="button"
                className="btn btn-primary rounded-xl"
                disabled={busy}
                onClick={() => pay("wallet")}
              >
                {busy ? (
                  <span className="loading loading-spinner loading-sm" />
                ) : (
                  <Send size={17} />
                )}
                Confirmar aporte
              </button>
              {token === "USDC" && (
                <button
                  type="button"
                  className="btn btn-ghost rounded-xl"
                  disabled={busy}
                  onClick={() => pay("qr")}
                >
                  Pagar desde el móvil (QR)
                </button>
              )}
            </div>
          ) : (
            <p className="mt-4 font-semibold text-warning">
              {quote.reason}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function Row({
  nombre,
  children,
}: {
  nombre: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap justify-between gap-x-4">
      <dt className="opacity-60">{nombre}</dt>
      <dd className="text-right font-semibold">{children}</dd>
    </div>
  );
}
