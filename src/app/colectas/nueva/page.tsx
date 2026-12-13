"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Keypair } from "@solana/web3.js";
import { ArrowLeft, CalendarDays, Plus } from "lucide-react";
import { AvisoError } from "@/components/aviso-error";
import { Pagina } from "@/components/pagina";
import { hoy, rutaDeColecta, type Colecta } from "@/lib/colecta";
import { aUnidades, esDireccionDeWallet } from "@/lib/solana";
import { guardarColecta } from "@/lib/store";
import { conectarWallet, mensajeDeError, useWallet } from "@/lib/wallet";

const sinSuscripcion = () => () => {};

export default function NuevaColecta() {
  const router = useRouter();
  const wallet = useWallet();
  // La fecha de hoy solo se conoce en el navegador.
  const minimo = useSyncExternalStore(sinSuscripcion, hoy, () => "");
  const [destinoEscrito, setDestino] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const destino = destinoEscrito ?? wallet ?? "";

  function crear(evento: React.SubmitEvent<HTMLFormElement>) {
    evento.preventDefault();
    const formulario = evento.currentTarget;
    const campos = new FormData(formulario);
    const texto = (nombre: string) => String(campos.get(nombre) ?? "").trim();

    const objetivo = aUnidades(texto("objetivo"));
    if (!texto("nombre")) return setError("Escribe un nombre.");
    if (!objetivo) return setError("El objetivo no es un monto válido.");
    if (texto("fechaLimite") < hoy()) {
      return setError("La fecha límite ya pasó.");
    }
    if (!esDireccionDeWallet(destino.trim())) {
      return setError("La dirección que recibe los aportes no es válida.");
    }

    const colecta: Colecta = {
      id: Keypair.generate().publicKey.toBase58(),
      nombre: texto("nombre"),
      descripcion: texto("descripcion"),
      objetivo,
      fechaLimite: texto("fechaLimite"),
      organizador: destino.trim(),
    };
    try {
      guardarColecta(colecta);
    } catch {
      return setError("El navegador no permitió guardar la colecta.");
    }

    formulario.reset();
    setDestino(null);
    setError(null);
    router.push(rutaDeColecta(colecta));
  }

  return (
    <Pagina activo="colectas">
        <Link href="/" className="btn btn-ghost btn-sm mb-6 -ml-3">
          <ArrowLeft size={16} />
          Volver
        </Link>

        <header className="mb-8">
          <h2 className="text-3xl font-bold">Crear nueva colecta</h2>
          <p className="mt-1 text-sm opacity-60">
            Completa los datos y comparte la colecta con tus amigos.
          </p>
        </header>

        {error && <AvisoError mensaje={error} />}

        <form
          onSubmit={crear}
          className="max-w-xl space-y-2 rounded-2xl border border-base-300 bg-base-100 p-6 md:p-8"
        >
          <fieldset className="fieldset">
            <legend className="fieldset-legend text-sm">
              Nombre de la colecta
            </legend>
            <input
              name="nombre"
              type="text"
              required
              maxLength={60}
              placeholder="Ej. Viaje de graduación"
              className="input w-full rounded-xl"
            />
          </fieldset>

          <fieldset className="fieldset">
            <legend className="fieldset-legend text-sm">Descripción</legend>
            <textarea
              name="descripcion"
              rows={4}
              maxLength={280}
              placeholder="Cuéntales a tus amigos para qué es la colecta..."
              className="textarea w-full rounded-xl"
            />
          </fieldset>

          <div className="grid gap-2 sm:grid-cols-2 sm:gap-5">
            <fieldset className="fieldset">
              <legend className="fieldset-legend text-sm">
                Objetivo de recaudación
              </legend>
              <label className="input w-full rounded-xl">
                <span className="opacity-60">$</span>
                <input
                  name="objetivo"
                  type="number"
                  required
                  min="0.01"
                  step="0.01"
                  inputMode="decimal"
                  placeholder="500.00"
                />
                <span className="text-xs font-semibold opacity-60">USDC</span>
              </label>
            </fieldset>

            <fieldset className="fieldset">
              <legend className="fieldset-legend text-sm">Fecha límite</legend>
              <label className="input w-full rounded-xl">
                <CalendarDays size={16} className="opacity-60" />
                <input
                  name="fechaLimite"
                  type="date"
                  min={minimo}
                  required
                  aria-label="Seleccionar fecha"
                />
              </label>
            </fieldset>
          </div>

          <fieldset className="fieldset">
            <legend className="fieldset-legend text-sm">
              Wallet que recibe los aportes
            </legend>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                required
                spellCheck={false}
                autoComplete="off"
                aria-label="Dirección de Solana"
                placeholder="Dirección de Solana"
                value={destino}
                onChange={(e) => setDestino(e.target.value)}
                className="input min-w-0 flex-1 rounded-xl font-mono"
              />
              <button
                type="button"
                className="btn rounded-xl"
                onClick={() =>
                  conectarWallet()
                    .then(() => {
                      setDestino(null);
                      setError(null);
                    })
                    .catch((e) => setError(mensajeDeError(e)))
                }
              >
                Usar mi wallet
              </button>
            </div>
            <p className="label whitespace-normal">
              El dinero llega directo a esta dirección. No se puede cambiar
              después.
            </p>
          </fieldset>

          <div className="flex flex-wrap justify-end gap-3 pt-6">
            <Link href="/" className="btn btn-ghost rounded-xl">
              Cancelar
            </Link>
            <button type="submit" className="btn btn-primary rounded-xl">
              <Plus size={19} />
              Crear colecta
            </button>
          </div>
        </form>
    </Pagina>
  );
}
