"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Send, Wallet } from "lucide-react";
import { getErrorMessage, useApi, useQuery } from "@/lib/api";
import { useSession } from "@/lib/auth/cliente";
import { fromUnits, formatUsd } from "@/lib/montos";
import { connectExternalWallet, useExternalWallet } from "@/lib/wallet-externa";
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
  const hayWallet = useExternalWallet();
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
        className="btn btn-primary"
      >
        Log in to contribute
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

  const pay = (method: "wallet" | "qr", externa = false) =>
    run(async () => {
      const instalada = externa ? await connectExternalWallet() : null;
      const preparado = await request<AportePreparado>("/api/contributions", {
        method: "POST",
        body: { ...pedido, method, payerWallet: instalada?.direccion },
      });
      if (preparado.payUrl) {
        setTracking({
          id: preparado.contributionId,
          payUrl: preparado.payUrl,
        });
        return;
      }
      let firmada: string;
      if (instalada) {
        firmada = await instalada.sign(preparado.transaction!);
      } else {
        const mia = perfil.datos?.walletAddress ??
          (await request<PerfilDto>("/api/me")).walletAddress;
        firmada = await sesion.signWithWallet(
          preparado.transaction!,
          mia!,
          preparado.network,
        );
      }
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
            Thanks. We verified your contribution:{" "}
            {formatUsd(contribution.outputUsdc!)} USDC reached the collection.{" "}
            <a
              className="link"
              href={getExplorerUrl(contribution)}
              target="_blank"
              rel="noreferrer"
            >
              View receipt
            </a>
          </Notice>
        ) : contribution?.status === "FAILED" ? (
          <Notice>
            The contribution was not completed. {contribution.failureReason}
          </Notice>
        ) : (
          <Notice tipo="info">
            {tracking.payUrl
              ? "Waiting for your payment. You can leave this page open."
              : "Verifying your contribution. It is not confirmed yet."}
          </Notice>
        )}
        {error && <Notice>{error}</Notice>}
        {tracking.payUrl && contribution?.status !== "CONFIRMED" && (
          <div className="mb-4 text-center">
            <p className="text-sm opacity-70">
              Scan with the wallet on your phone
            </p>
            <QrCodeImage valor={tracking.payUrl} titulo="Payment QR code" />
            <a className="btn btn-ghost btn-sm mt-2" href={tracking.payUrl}>
              Open in my wallet
            </a>
          </div>
        )}
        <button type="button" className="btn" onClick={reset}>
          Make another contribution
        </button>
      </div>
    );
  }

  return (
    <div>
      {error && <Notice>{error}</Notice>}
      <form onSubmit={fetchQuote} className="space-y-4">
        <div role="group" aria-label="Currency" className="join">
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
          <label className="input">
            <input
              type="number"
              required
              min={token === "SOL" ? "0.001" : "0.01"}
              step={token === "SOL" ? "0.001" : "0.01"}
              inputMode="decimal"
              aria-label="Amount"
              placeholder={token === "SOL" ? "0.1" : "10.00"}
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                setQuote(null);
              }}
            />
            <span className="text-xs font-semibold opacity-70">{token}</span>
          </label>
          <button
            type="submit"
            className="btn"
            disabled={busy}
          >
            Review
          </button>
        </div>
      </form>

      {quote && (
        <div className="mt-5 rounded-xl border border-base-300 p-4 text-sm">
          <dl className="space-y-2">
            <Row nombre="You give">
              {fromUnits(
                quote.inputAmount,
                quote.token === "SOL" ? 9 : 6,
              )}{" "}
              {quote.token}
            </Row>
            {quote.price && (
              <>
                <Row nombre="SOL price (CoinGecko)">
                  {formatUsd(Math.round(quote.price.usd * 1e6))} ·{" "}
                  {new Date(quote.price.fetchedAt).toLocaleTimeString("en-US")}
                </Row>
                <Row nombre="Estimated value">
                  {formatUsd(quote.estimatedUsd)}
                </Row>
              </>
            )}
            <Row nombre="Reaches the collection (estimated)">
              {formatUsd(quote.estimatedUsdc)} USDC
            </Row>
            {quote.token === "SOL" && quote.available && (
              <Row nombre="Guaranteed minimum">
                {formatUsd(quote.minOutputUsdc)} USDC
              </Row>
            )}
            <Row nombre="Recipient">
              <span className="font-mono text-xs break-all">
                {quote.destination}
              </span>
            </Row>
          </dl>
          {quote.price && (
            <p className="mt-3 text-xs opacity-70">
              {quote.network === "devnet"
                ? "The swap uses a small Orca test pool on devnet. Its rate differs from the CoinGecko market price."
                : "The price is a market reference, so the swap result can vary."}
            </p>
          )}
          {quote.available ? (
            <div className="mt-4 flex flex-wrap gap-3">
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy}
                onClick={() => pay("wallet")}
              >
                {busy ? (
                  <span className="loading loading-spinner loading-sm" />
                ) : (
                  <Send size={18} strokeWidth={1.5} />
                )}
                Confirm contribution
              </button>
              {hayWallet && (
                <button
                  type="button"
                  className="btn"
                  disabled={busy}
                  onClick={() => pay("wallet", true)}
                >
                  <Wallet size={18} strokeWidth={1.5} />
                  Pay with Phantom or Solflare
                </button>
              )}
              {token === "USDC" && (
                <button
                  type="button"
                  className="btn btn-ghost"
                  disabled={busy}
                  onClick={() => pay("qr")}
                >
                  Pay from your phone (QR)
                </button>
              )}
            </div>
          ) : (
            <p className="mt-4 font-medium">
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
      <dt className="opacity-70">{nombre}</dt>
      <dd className="text-right font-semibold">{children}</dd>
    </div>
  );
}
