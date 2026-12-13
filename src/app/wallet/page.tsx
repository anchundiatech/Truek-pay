"use client";

import { useEffect, useState } from "react";
import { Connection } from "@solana/web3.js";
import { RefreshCw } from "lucide-react";
import { AvisoError } from "@/components/aviso-error";
import { Pagina } from "@/components/pagina";
import { formatoUsd } from "@/lib/colecta";
import { obtenerSaldos } from "@/lib/solana";
import { useRpc } from "@/lib/store";
import {
  conectarWallet,
  desconectarWallet,
  mensajeDeError,
  useWallet,
} from "@/lib/wallet";

export default function MiWallet() {
  const wallet = useWallet();
  const rpc = useRpc();
  const [version, setVersion] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [resultado, setResultado] = useState<{
    clave: string;
    sol?: number;
    usdc?: number;
    error?: string;
  } | null>(null);
  const clave = `${rpc}|${wallet}|${version}`;

  useEffect(() => {
    if (!wallet) return;
    let vigente = true;
    obtenerSaldos(new Connection(rpc, "confirmed"), wallet).then(
      (saldos) => vigente && setResultado({ clave, ...saldos }),
      (e) =>
        vigente && setResultado({ clave, error: mensajeDeError(e) }),
    );
    return () => {
      vigente = false;
    };
  }, [rpc, wallet, clave]);

  const saldos = resultado?.clave === clave ? resultado : null;
  const mensaje = error ?? saldos?.error;

  return (
    <Pagina activo="wallet">
      <header className="mb-8">
        <h2 className="text-3xl font-bold">Mi wallet</h2>
        <p className="mt-1 text-sm opacity-60">
          Saldos en la red de pruebas de Solana (devnet).
        </p>
      </header>

      {mensaje && <AvisoError mensaje={mensaje} />}

      {!wallet ? (
        <button
          type="button"
          className="btn btn-primary rounded-xl"
          onClick={() => {
            setError(null);
            conectarWallet().catch((e) => setError(mensajeDeError(e)));
          }}
        >
          Conectar wallet
        </button>
      ) : (
        <div className="max-w-xl">
          <p className="mb-5 font-mono text-sm break-all">{wallet}</p>
          <div className="grid gap-5 sm:grid-cols-2">
            <article className="rounded-2xl bg-secondary p-6 text-secondary-content">
              <p className="text-sm opacity-70">USDC</p>
              <p className="mt-2 text-3xl font-bold">
                {saldos?.usdc === undefined ? "—" : formatoUsd(saldos.usdc)}
              </p>
            </article>
            <article className="rounded-2xl border border-base-300 p-6">
              <p className="text-sm opacity-60">SOL (para comisiones)</p>
              <p className="mt-2 text-3xl font-bold">
                {saldos?.sol === undefined ? "—" : saldos.sol.toFixed(4)}
              </p>
            </article>
          </div>
          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              className="btn rounded-xl"
              onClick={() => setVersion((v) => v + 1)}
            >
              <RefreshCw size={17} />
              Actualizar
            </button>
            <button
              type="button"
              className="btn btn-ghost rounded-xl"
              onClick={() =>
                desconectarWallet().catch((e) => setError(mensajeDeError(e)))
              }
            >
              Desconectar
            </button>
          </div>
          <p className="mt-8 text-sm opacity-60">
            ¿Sin fondos de prueba? Pide USDC en{" "}
            <a
              className="link"
              href="https://faucet.circle.com"
              target="_blank"
              rel="noreferrer"
            >
              faucet.circle.com
            </a>{" "}
            (elige Solana Devnet) y SOL en{" "}
            <a
              className="link"
              href="https://faucet.solana.com"
              target="_blank"
              rel="noreferrer"
            >
              faucet.solana.com
            </a>
            .
          </p>
        </div>
      )}
    </Pagina>
  );
}
