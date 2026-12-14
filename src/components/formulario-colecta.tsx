"use client";

import { useState, useSyncExternalStore } from "react";
import { getErrorMessage, useApi } from "@/lib/api";
import { fromUnits } from "@/lib/montos";
import type { ColectaDto } from "@/lib/tipos";
import { Notice } from "./aviso";

const noopSubscribe = () => () => {};
const toLocalDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Crea (sin `colecta`) o edita. */
export function CollectionForm({
  colecta,
  wallet,
  onSave,
  children,
}: {
  colecta?: ColectaDto;
  wallet?: string | null;
  onSave: (c: ColectaDto) => void;
  children?: React.ReactNode;
}) {
  const request = useApi();
  const hoy = useSyncExternalStore(
    noopSubscribe,
    () => toLocalDate(new Date()),
    () => "",
  );
  const [typedDestination, setDestination] = useState<string | null>(
    colecta?.organizerWallet ?? null,
  );
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const destino = typedDestination ?? wallet ?? "";

  async function submit(evento: React.SubmitEvent<HTMLFormElement>) {
    evento.preventDefault();
    const formulario = evento.currentTarget;
    const campos = new FormData(formulario);
    const getText = (n: string) => String(campos.get(n) ?? "").trim();
    const dia = getText("deadline");
    // La fecha límite incluye todo el día elegido, en la hora local.
    const limite = new Date(`${dia}T23:59:59`);
    if (Number.isNaN(limite.getTime()) || limite.getTime() < Date.now()) {
      return setError("La fecha límite ya pasó.");
    }
    const datos = {
      title: getText("title"),
      description: getText("description"),
      imageUrl: getText("imageUrl"),
      goalUsd: getText("goalUsd"),
      deadline: limite.toISOString(),
      organizerWallet: destino.trim(),
    };
    setSubmitting(true);
    setError(null);
    try {
      const guardada = await request<ColectaDto>(
        colecta ? `/api/collections/${colecta.id}` : "/api/collections",
        { method: colecta ? "PATCH" : "POST", body: datos },
      );
      if (!colecta) {
        formulario.reset();
        setDestination(null);
      }
      onSave(guardada);
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      {error && <Notice>{error}</Notice>}
      <form
        onSubmit={submit}
        className="max-w-xl space-y-2 rounded-2xl border border-base-300 bg-base-100 p-6 md:p-8"
      >
        <Field titulo="Nombre de la colecta">
          <input
            name="title"
            required
            maxLength={60}
            defaultValue={colecta?.title}
            placeholder="Ej. Viaje de graduación"
            className="input w-full rounded-xl"
          />
        </Field>
        <Field titulo="Descripción">
          <textarea
            name="description"
            rows={4}
            maxLength={280}
            defaultValue={colecta?.description}
            placeholder="Cuéntales a tus amigos para qué es la colecta..."
            className="textarea w-full rounded-xl"
          />
        </Field>
        <Field titulo="Imagen (opcional)">
          <input
            name="imageUrl"
            type="url"
            maxLength={500}
            defaultValue={colecta?.imageUrl ?? ""}
            placeholder="https://…"
            className="input w-full rounded-xl"
          />
        </Field>
        <div className="grid gap-2 sm:grid-cols-2 sm:gap-5">
          <Field titulo="Objetivo de recaudación">
            <label className="input w-full rounded-xl">
              <span className="opacity-60">$</span>
              <input
                name="goalUsd"
                type="number"
                required
                min="0.01"
                step="0.01"
                inputMode="decimal"
                defaultValue={colecta && fromUnits(colecta.goalUsd)}
                placeholder="500.00"
              />
              <span className="text-xs font-semibold opacity-60">USD</span>
            </label>
          </Field>
          <Field titulo="Fecha límite">
            <input
              name="deadline"
              type="date"
              required
              min={hoy}
              aria-label="Fecha límite"
              defaultValue={colecta && toLocalDate(new Date(colecta.deadline))}
              className="input w-full rounded-xl"
            />
          </Field>
        </div>
        <Field titulo="Wallet que recibe los aportes">
          <input
            required
            spellCheck={false}
            autoComplete="off"
            aria-label="Wallet receptora"
            placeholder="Dirección de Solana"
            value={destino}
            onChange={(e) => setDestination(e.target.value)}
            className="input w-full rounded-xl font-mono"
          />
          <p className="label whitespace-normal">
            El dinero llega directo a esta dirección, en USDC.
            {wallet && destino !== wallet && (
              <button
                type="button"
                className="link ml-1"
                onClick={() => setDestination(wallet)}
              >
                Usar mi wallet
              </button>
            )}
          </p>
        </Field>
        <div className="flex flex-wrap justify-end gap-3 pt-6">
          {children}
          <button
            type="submit"
            className="btn btn-primary rounded-xl"
            disabled={submitting}
          >
            {submitting && <span className="loading loading-spinner loading-sm" />}
            {colecta ? "Guardar cambios" : "Crear colecta"}
          </button>
        </div>
      </form>
    </>
  );
}

function Field({
  titulo,
  children,
}: {
  titulo: string;
  children: React.ReactNode;
}) {
  return (
    <fieldset className="fieldset">
      <legend className="fieldset-legend text-sm">{titulo}</legend>
      {children}
    </fieldset>
  );
}
