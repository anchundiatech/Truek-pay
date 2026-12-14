import { Keypair, SystemProgram, type PublicKey } from "@solana/web3.js";
import { describe, expect, it } from "vitest";
import type { SwapJupiter } from "@/lib/jupiter";
import { toUnits, fromUnits } from "@/lib/montos";
import { acceptsContributions, getStatus, createSlug } from "@/lib/server/colectas";
import { getConfig, USDC_OFICIAL } from "@/lib/server/config";
import { buildSwapInstructions } from "@/lib/solana/transacciones";
import { verifyContribution } from "@/lib/solana/verificar";
import { safePath } from "@/lib/url";
import { nuevaColecta } from "@/lib/validacion";
import { buildTestSwap, buildTestTx } from "./fixtures";

const n = (v: number | string) => BigInt(v);

describe("montos y colectas", () => {
  it("convierte importes sin usar floats", () => {
    expect(toUnits("12.5")).toBe(n(12_500_000));
    expect(toUnits("0.000000001", 9)).toBe(n(1));
    for (const malo of ["0", "-1", "1.0000001", "abc", "1e3", ""]) {
      expect(toUnits(malo)).toBeNull();
    }
    expect(fromUnits(n(12_500_000))).toBe("12.5");
    expect(fromUnits(1, 9)).toBe("0.000000001");
  });

  it("calcula el estado y si admite aportes", () => {
    const base = {
      status: "ACTIVE" as const,
      totalUsdc: n(0),
      goalUsd: n(100),
      deadline: new Date("2030-01-01"),
    };
    const ahora = new Date("2029-01-01");
    expect(getStatus(base, ahora)).toBe("ACTIVE");
    expect(getStatus({ ...base, totalUsdc: n(100) }, ahora)).toBe("COMPLETED");
    expect(getStatus(base, new Date("2031-01-01"))).toBe("EXPIRED");
    expect(getStatus({ ...base, status: "CLOSED" }, ahora)).toBe("CLOSED");
    expect(acceptsContributions({ ...base, status: "COMPLETED" }, ahora)).toBe(true);
    expect(acceptsContributions({ ...base, status: "CLOSED" }, ahora)).toBe(false);
  });

  it("genera slugs legibles y únicos", () => {
    expect(createSlug("¡Viaje a la Playa ñ!")).toMatch(
      /^viaje-a-la-playa-n-[0-9a-f]{6}$/,
    );
    expect(createSlug("🎉")).toMatch(/^colecta-/);
    expect(createSlug("a")).not.toBe(createSlug("a"));
  });

  it("valida el formulario de colecta", () => {
    const valida = {
      title: "Regalo",
      goalUsd: "10",
      deadline: "2030-01-01T00:00:00Z",
      organizerWallet: Keypair.generate().publicKey.toBase58(),
    };
    expect(nuevaColecta.safeParse(valida).success).toBe(true);
    for (const cambio of [
      { title: "  " },
      { goalUsd: "0" },
      { deadline: "2001-01-01T00:00:00Z" },
      { deadline: "mañana" },
      { organizerWallet: "hola" },
      { imageUrl: "javascript:alert(1)" },
      { imageUrl: "http://sin-cifrar.example/a.png" },
    ]) {
      expect(nuevaColecta.safeParse({ ...valida, ...cambio }).success).toBe(
        false,
      );
    }
  });

  it("solo redirige a rutas internas", () => {
    expect(safePath("/c/abc#aportar")).toBe("/c/abc#aportar");
    for (const malo of ["https://x.com", "//x.com", "/\\x.com", null]) {
      expect(safePath(malo)).toBe("/dashboard");
    }
  });
});

describe("red", () => {
  const withEnv = (env: Record<string, string>, fn: () => void) => {
    const antes = { ...process.env };
    Object.assign(process.env, env);
    try {
      fn();
    } finally {
      process.env = antes;
    }
  };

  it("usa devnet por defecto y bloquea mainnet sin autorización", () => {
    withEnv({ SOLANA_NETWORK: "", ALLOW_MAINNET: "", USDC_MINT: "" }, () => {
      expect(getConfig()).toMatchObject({
        red: "devnet",
        usdcMint: USDC_OFICIAL.devnet,
        swapDisponible: false,
      });
    });
    withEnv({ SOLANA_NETWORK: "mainnet-beta", ALLOW_MAINNET: "" }, () => {
      expect(() => getConfig()).toThrow(/ALLOW_MAINNET/);
    });
    withEnv(
      {
        SOLANA_NETWORK: "mainnet-beta",
        ALLOW_MAINNET: "true",
        USDC_MINT: USDC_OFICIAL.devnet,
      },
      () => expect(() => getConfig()).toThrow(/oficial/),
    );
  });
});

const newKey = () => Keypair.generate().publicKey;

describe("verificación en cadena", () => {
  const [pagador, organizador, referencia] = [newKey(), newKey(), newKey()];
  const mint = USDC_OFICIAL.devnet;
  const esperado = {
    organizador: organizador.toBase58(),
    usdcMint: mint,
    referencia: referencia.toBase58(),
    minimo: n(1000),
    pagador: pagador.toBase58(),
  };
  const tx = (cambios: Partial<Parameters<typeof buildTestTx>[0]> = {}) =>
    buildTestTx({
      cuentas: [pagador, organizador, referencia],
      organizador,
      mint,
      antes: 500,
      despues: 1500,
      ...cambios,
    });

  it("cuenta lo que realmente subió el saldo", () => {
    expect(verifyContribution(tx(), esperado)).toEqual({
      ok: true,
      recibido: n(1000),
      pagador: pagador.toBase58(),
    });
  });

  it.each([
    ["fallida", { error: { InstructionError: [0, "x"] } }],
    ["importe menor", { despues: 1499 }],
    ["otra mint", { mint: USDC_OFICIAL["mainnet-beta"] }],
    ["otro destinatario", { organizador: newKey() }],
    ["sin la referencia", { cuentas: [pagador, organizador] }],
    ["pagada por otra wallet", { cuentas: [newKey(), organizador, referencia] }],
    [
      "del organizador a sí mismo",
      { cuentas: [organizador, pagador, referencia] },
    ],
  ])("rechaza una transacción %s", (_nombre, cambios) => {
    expect(
      verifyContribution(tx(cambios as { cuentas?: PublicKey[] }), esperado).ok,
    ).toBe(false);
  });
});

describe("instrucciones de Jupiter", () => {
  const [usuario, organizador, referencia] = [newKey(), newKey(), newKey()];
  const usdcMint = newKey();
  const prepare = (mutate: (s: SwapJupiter) => void = () => {}) => {
    const swap = buildTestSwap(usuario, organizador, usdcMint);
    mutate(swap);
    return () =>
      buildSwapInstructions({ swap, usuario, organizador, usdcMint, referencia });
  };

  it("acepta un cambio hacia la colecta y añade la referencia", () => {
    const instrucciones = prepare()();
    expect(
      instrucciones.at(-1)!.keys.some((k) => k.pubkey.equals(referencia)),
    ).toBe(true);
  });

  it.each<[string, (s: SwapJupiter) => void]>([
    [
      "envía el USDC a otra cuenta",
      (s) => (s.swapInstruction.accounts[2].pubkey = newKey().toBase58()),
    ],
    [
      "mueve SOL a un tercero",
      (s) =>
        (s.setupInstructions[1].accounts[1].pubkey = newKey().toBase58()),
    ],
    [
      "usa un programa desconocido",
      (s) => (s.setupInstructions[0].programId = newKey().toBase58()),
    ],
    [
      "aprueba un delegado",
      (s) => (s.cleanupInstruction!.data = Buffer.from([4]).toString("base64")),
    ],
    [
      "exige otro firmante",
      (s) => (s.swapInstruction.accounts[1].isSigner = true),
    ],
    [
      "incluye una propina",
      (s) =>
        (s.tipInstruction = {
          programId: SystemProgram.programId.toBase58(),
          accounts: [],
          data: "",
        }),
    ],
  ])("rechaza un cambio que %s", (_nombre, mutate) => {
    expect(prepare(mutate)).toThrow(/no es seguro/);
  });
});
