"use client";

import { useState, useSyncExternalStore } from "react";
import { getErrorMessage, useApi } from "@/lib/api";
import { fromUnits, splitAmount, toUnits } from "@/lib/montos";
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
  const [meta, setMeta] = useState(colecta ? fromUnits(colecta.goalUsd) : "");
  const [personas, setPersonas] = useState(String(colecta?.splitCount ?? ""));
  const unidades = toUnits(meta);
  const cuota =
    unidades && Number(personas) >= 1 && Number.isInteger(Number(personas))
      ? splitAmount(Number(unidades), Number(personas))
      : null;

  async function submit(evento: React.SubmitEvent<HTMLFormElement>) {
    evento.preventDefault();
    const formulario = evento.currentTarget;
    const campos = new FormData(formulario);
    const getText = (n: string) => String(campos.get(n) ?? "").trim();
    const dia = getText("deadline");
    // La fecha límite incluye todo el día elegido, en la hora local.
    const limite = new Date(`${dia}T23:59:59`);
    if (Number.isNaN(limite.getTime()) || limite.getTime() < Date.now()) {
      return setError("The deadline has already passed.");
    }
    const datos = {
      title: getText("title"),
      description: getText("description"),
      imageUrl: getText("imageUrl"),
      goalUsd: getText("goalUsd"),
      splitCount: personas,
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
        setMeta("");
        setPersonas("");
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
        <Field titulo="Collection name">
          <input
            name="title"
            required
            maxLength={60}
            defaultValue={colecta?.title}
            placeholder="Graduation trip"
            className="input w-full"
          />
        </Field>
        <Field titulo="Description">
          <textarea
            name="description"
            rows={4}
            maxLength={280}
            defaultValue={colecta?.description}
            placeholder="What the money is for"
            className="textarea w-full"
          />
        </Field>
        <Field titulo="Image (optional)">
          <input
            name="imageUrl"
            type="url"
            maxLength={500}
            defaultValue={colecta?.imageUrl ?? ""}
            placeholder="https://…"
            className="input w-full"
          />
        </Field>
        <div className="grid gap-2 sm:grid-cols-2 sm:gap-5">
          <Field titulo="Fundraising goal">
            <label className="input w-full">
              <span className="opacity-70">$</span>
              <input
                name="goalUsd"
                type="number"
                required
                min="0.01"
                step="0.01"
                inputMode="decimal"
                value={meta}
                onChange={(e) => setMeta(e.target.value)}
                placeholder="500.00"
              />
              <span className="text-xs font-semibold opacity-70">USD</span>
            </label>
          </Field>
          <Field titulo="Deadline">
            <input
              name="deadline"
              type="date"
              required
              min={hoy}
              aria-label="Deadline"
              defaultValue={colecta && toLocalDate(new Date(colecta.deadline))}
              className="input w-full"
            />
          </Field>
        </div>
        <Field titulo="People splitting it (optional)">
          <input
            type="number"
            min="1"
            max="1000"
            step="1"
            inputMode="numeric"
            aria-label="People splitting it"
            placeholder="4"
            value={personas}
            onChange={(e) => setPersonas(e.target.value)}
            className="input w-full"
          />
          <p className="label whitespace-normal">
            {cuota
              ? `Each person pays ${cuota} USDC.`
              : "Leave it empty to let everyone choose their amount."}
          </p>
        </Field>
        <Field titulo="Receiving wallet">
          <input
            required
            spellCheck={false}
            autoComplete="off"
            aria-label="Receiving wallet"
            placeholder="Solana address"
            value={destino}
            onChange={(e) => setDestination(e.target.value)}
            className="input w-full font-mono"
          />
          <p className="label whitespace-normal">
            Money goes straight to this address, in USDC.
            {wallet && destino !== wallet && (
              <button
                type="button"
                className="link ml-1"
                onClick={() => setDestination(wallet)}
              >
                Use my wallet
              </button>
            )}
          </p>
        </Field>
        <div className="flex flex-wrap justify-end gap-3 pt-6">
          {children}
          <button
            type="submit"
            className="btn btn-primary"
            disabled={submitting}
          >
            {submitting && <span className="loading loading-spinner loading-sm" />}
            {colecta ? "Save changes" : "Create collection"}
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
