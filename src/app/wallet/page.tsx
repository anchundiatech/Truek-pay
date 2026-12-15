"use client";

import { useState } from "react";
import { Copy, RefreshCw } from "lucide-react";
import { Notice, Loading } from "@/components/aviso";
import { PageLayout } from "@/components/pagina";
import { useQuery } from "@/lib/api";
import { formatUsd } from "@/lib/montos";
import type { Red } from "@/lib/tipos";

interface Saldos {
  network: Red;
  address: string | null;
  lamports?: number;
  usdc?: number;
}

export default function WalletPage() {
  return (
    <PageLayout activo="wallet">
      <Content />
    </PageLayout>
  );
}

function Content() {
  const { datos, error, cargando, reload } =
    useQuery<Saldos>("/api/wallet");
  const [notice, setNotice] = useState("");

  return (
    <div className="max-w-xl">
      <h1 className="mb-6 text-3xl font-semibold">My wallet</h1>
      {error && <Notice retry={reload}>{error}</Notice>}
      {!datos && cargando && <Loading />}
      {datos && !datos.address && (
        <Notice tipo="info" retry={reload}>
          Your wallet is still being created
        </Notice>
      )}
      {datos?.address && (
        <>
          <p className="text-sm opacity-70">Your address for receiving money</p>
          <p className="mb-5 font-mono text-sm break-all">{datos.address}</p>
          <div className="grid gap-5 sm:grid-cols-2">
            <article className="rounded-2xl bg-secondary p-6 text-secondary-content">
              <p className="text-sm opacity-70">USDC</p>
              <p className="mt-2 text-3xl font-semibold">
                {formatUsd(datos.usdc!)}
              </p>
            </article>
            <article className="rounded-2xl border border-base-300 p-6">
              <p className="text-sm opacity-70">SOL</p>
              <p className="mt-2 text-3xl font-semibold">
                {(datos.lamports! / 1e9).toFixed(4)}
              </p>
              <p className="text-xs opacity-70">Covers transaction fees</p>
            </article>
          </div>
          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              className="btn"
              onClick={() =>
                navigator.clipboard.writeText(datos.address!).then(
                  () => setNotice("Address copied"),
                  () => setNotice("Could not copy"),
                )
              }
            >
              <Copy size={18} strokeWidth={1.5} />
              Copy address
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={reload}
              disabled={cargando}
            >
              <RefreshCw size={18} strokeWidth={1.5} />
              Refresh
            </button>
          </div>
          <p role="status" className="mt-2 text-sm">
            {notice}
          </p>
          {datos.network === "devnet" && (
            <p className="mt-8 text-sm opacity-70">
              You are on the test network. Get USDC at{" "}
              <a className="link" href="https://faucet.circle.com" target="_blank" rel="noreferrer">
                faucet.circle.com
              </a>{" "}
              (Solana Devnet) and SOL at{" "}
              <a className="link" href="https://faucet.solana.com" target="_blank" rel="noreferrer">
                faucet.solana.com
              </a>
              .
            </p>
          )}
        </>
      )}
    </div>
  );
}
