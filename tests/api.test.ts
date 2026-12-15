// Las rutas reales contra PostgreSQL. Solo se sustituyen Privy (perfil), el RPC
// de Solana y las APIs externas.
import { generateKeyPairSync, randomUUID, sign } from "node:crypto";
import {
  Connection,
  Keypair,
  PublicKey,
  VersionedTransaction,
} from "@solana/web3.js";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { buildTestPool, buildTestSwap, buildTestTx } from "./fixtures";

const estado = vi.hoisted(() => ({
  altura: 10,
  perfiles: new Map<string, { email: string; walletAddress: string }>(),
}));

vi.mock("next/server", () => ({ connection: async () => {} }));
// getBlockHeight se define en el constructor: no se puede espiar en el prototipo.
vi.mock("@solana/web3.js", async (original) => {
  const web3 = await original<typeof import("@solana/web3.js")>();
  class Conexion extends web3.Connection {
    constructor(...args: ConstructorParameters<typeof web3.Connection>) {
      super(...args);
      this.getBlockHeight = async () => estado.altura;
    }
  }
  return { ...web3, Connection: Conexion };
});
vi.mock("@/lib/auth/privy", async (original) => ({
  ...(await original<typeof import("@/lib/auth/privy")>()),
  getPrivyProfile: async (id: string) => ({
    phone: null,
    ...estado.perfiles.get(id)!,
  }),
}));

const claves = generateKeyPairSync("ec", { namedCurve: "P-256" });
const APP_ID = "app-de-prueba";

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.NEXT_PUBLIC_PRIVY_APP_ID = APP_ID;
process.env.PRIVY_APP_SECRET = "secreto-de-prueba";
process.env.PRIVY_VERIFICATION_KEY = claves.publicKey
  .export({ type: "spki", format: "pem" })
  .toString();
process.env.SOLANA_NETWORK = "devnet";
process.env.USDC_MINT = "";

const USDC = "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU";
const USDC_MAINNET = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

function token(sub: string, cambios: Record<string, unknown> = {}) {
  const toBase64 = (o: unknown) =>
    Buffer.from(JSON.stringify(o)).toString("base64url");
  const ahora = Math.floor(Date.now() / 1000);
  const datos = `${toBase64({ alg: "ES256", typ: "JWT" })}.${toBase64({
    sub,
    aud: APP_ID,
    iss: "privy.io",
    sid: "s",
    iat: ahora,
    exp: ahora + 600,
    ...cambios,
  })}`;
  const firma = sign("sha256", Buffer.from(datos), {
    key: claves.privateKey,
    dsaEncoding: "ieee-p1363",
  });
  return `${datos}.${firma.toString("base64url")}`;
}

function createPerson() {
  const wallet = Keypair.generate();
  const id = `did:privy:${randomUUID()}`;
  estado.perfiles.set(id, {
    email: `${id.slice(-6)}@ejemplo.test`,
    walletAddress: wallet.publicKey.toBase58(),
  });
  return { id, wallet, token: token(id) };
}

const conBd = Boolean(process.env.TEST_DATABASE_URL);

describe.skipIf(!conBd)("API", async () => {
  if (!conBd) return;
  const { db } = await import("@/lib/server/db");
  const rutas = {
    me: await import("@/app/api/me/route"),
    colectas: await import("@/app/api/collections/route"),
    colecta: await import("@/app/api/collections/[key]/route"),
    resumen: await import("@/app/api/collections/[key]/summary/route"),
    importar: await import("@/app/api/collections/import/route"),
    cotizar: await import("@/app/api/contributions/quote/route"),
    aportes: await import("@/app/api/contributions/route"),
    confirmar: await import("@/app/api/contributions/confirm/route"),
    panel: await import("@/app/api/dashboard/route"),
    precio: await import("@/app/api/prices/sol/route"),
    pagar: await import("@/app/api/collections/[key]/pay/route"),
  };

  const buildRequest = (quien: { token: string } | null, body?: unknown) =>
    new Request("http://prueba/", {
      method: body ? "POST" : "GET",
      headers: quien ? { authorization: `Bearer ${quien.token}` } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
  const withKey = (key: string) => ({ params: Promise.resolve({ key }) });
  const readResponse = async (r: Response | Promise<Response>) => {
    const respuesta = await r;
    return { estado: respuesta.status, datos: await respuesta.json() };
  };

  // Cadena simulada: guarda lo enviado y devuelve lo que se le indique.
  const cadena = {
    enviadas: [] as VersionedTransaction[],
    porFirma: new Map<string, unknown>(),
    porReferencia: new Map<string, string[]>(),
    simulacion: null as unknown,
    precio: 150,
    swap: null as null | (() => unknown),
    consultasPrecio: 0,
  };

  beforeEach(async () => {
    await db().$executeRawUnsafe(
      'TRUNCATE "SwapRecord","Contribution","Collection","User","PriceSnapshot" CASCADE',
    );
    Object.assign(cadena, {
      enviadas: [],
      simulacion: null,
      precio: 150,
      swap: null,
      consultasPrecio: 0,
    });
    estado.altura = 10;
    cadena.porFirma.clear();
    cadena.porReferencia.clear();
    process.env.SOLANA_NETWORK = "devnet";
    delete process.env.ALLOW_MAINNET;

    const rpc = Connection.prototype;
    vi.spyOn(rpc, "getLatestBlockhash").mockResolvedValue({
      blockhash: Keypair.generate().publicKey.toBase58(),
      lastValidBlockHeight: 100,
    });
    vi.spyOn(rpc, "simulateTransaction").mockImplementation(
      async () => ({ value: { err: cadena.simulacion } }) as never,
    );
    vi.spyOn(rpc, "sendRawTransaction").mockImplementation(async (bytes) => {
      cadena.enviadas.push(
        VersionedTransaction.deserialize(bytes as Uint8Array),
      );
      return "ok";
    });
    vi.spyOn(rpc, "getParsedTransaction").mockImplementation(
      async (firma) => (cadena.porFirma.get(firma) ?? null) as never,
    );
    vi.spyOn(rpc, "getSignaturesForAddress").mockImplementation(
      async (ref) =>
        (cadena.porReferencia.get(ref.toBase58()) ?? []).map(
          (signature) => ({ signature }),
        ) as never,
    );
    // Pool de prueba de devnet: 100 USDC por SOL y 1000 USDC de liquidez.
    vi.spyOn(rpc, "getAccountInfo").mockImplementation(
      async () =>
        ({
          owner: new PublicKey("whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc"),
          data: buildTestPool(new PublicKey(USDC)),
        }) as never,
    );
    vi.spyOn(rpc, "getTokenAccountBalance").mockResolvedValue({
      context: { slot: 1 },
      value: { amount: "1000000000" },
    } as never);
    vi.spyOn(rpc, "getSignatureStatuses").mockResolvedValue({
      context: { slot: 1 },
      value: [null],
    });
    vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
      const texto = String(url);
      if (texto.includes("coingecko")) {
        cadena.consultasPrecio++;
        return Response.json({ solana: { usd: cadena.precio } });
      }
      if (texto.includes("jup.ag") && cadena.swap) {
        return Response.json(cadena.swap());
      }
      return new Response("no", { status: 500 });
    });
  });

  afterAll(async () => {
    vi.restoreAllMocks();
    await db().$disconnect();
  });

  const collectionData = (wallet: string, extra = {}) => ({
    title: "Viaje a la playa",
    description: "Con amigos",
    goalUsd: "100",
    deadline: new Date(Date.now() + 86_400_000).toISOString(),
    organizerWallet: wallet,
    ...extra,
  });

  async function setupScenario() {
    const org = createPerson();
    const ana = createPerson();
    const { datos: colecta } = await readResponse(
      rutas.colectas.POST(
        buildRequest(org, collectionData(org.wallet.publicKey.toBase58())),
      ),
    );
    return { org, ana, colecta };
  }

  const signBase64 = (base64: string, clave: Keypair) => {
    const tx = VersionedTransaction.deserialize(Buffer.from(base64, "base64"));
    tx.sign([clave]);
    return Buffer.from(tx.serialize()).toString("base64");
  };

  async function signatureOf(base64: string) {
    const { getBase58Decoder } = await import("@solana/kit");
    return getBase58Decoder().decode(
      VersionedTransaction.deserialize(Buffer.from(base64, "base64"))
        .signatures[0],
    );
  }

  /** Lo que la cadena mostraría al ejecutarse una transacción. */
  function mockExecuted(
    firma: string,
    pagador: PublicKey,
    organizador: PublicKey,
    referencia: string,
    recibido: number,
    mint = USDC,
  ) {
    cadena.porFirma.set(
      firma,
      buildTestTx({
        cuentas: [pagador, organizador, new PublicKey(referencia)],
        organizador,
        mint,
        antes: 0,
        despues: recibido,
      }),
    );
  }

  async function contribute(
    quien: ReturnType<typeof createPerson>,
    colectaId: string,
    cambios = {},
  ) {
    return readResponse(
      rutas.aportes.POST(
        buildRequest(quien, {
          collectionId: colectaId,
          token: "USDC",
          amount: "25",
          ...cambios,
        }),
      ),
    );
  }

  const referenceOf = async (id: string) =>
    (await db().contribution.findUniqueOrThrow({ where: { id } })).reference;

  const confirm = (quien: { token: string }, body: unknown) =>
    readResponse(rutas.confirmar.POST(buildRequest(quien, body)));

  it("registra al usuario en su primer inicio de sesión y lo recupera", async () => {
    const ana = createPerson();
    const primero = await readResponse(rutas.me.GET(buildRequest(ana)));
    expect(primero.datos.walletAddress).toBe(ana.wallet.publicKey.toBase58());
    await readResponse(rutas.me.POST(buildRequest(ana, {})));
    expect(await db().user.count()).toBe(1);
  });

  it("rechaza sesiones ausentes, caducadas, ajenas o manipuladas", async () => {
    const ana = createPerson();
    for (const t of [
      null,
      { token: "x.y.z" },
      { token: token(ana.id, { exp: 1 }) },
      { token: token(ana.id, { aud: "otra-app" }) },
      { token: `${ana.token.slice(0, -4)}AAAA` },
    ]) {
      expect((await readResponse(rutas.me.GET(buildRequest(t)))).estado).toBe(401);
    }
  });

  it("crea, valida, publica y edita colectas", async () => {
    const { org, colecta } = await setupScenario();
    expect(colecta.slug).toMatch(/^viaje-a-la-playa-[0-9a-f]{6}$/);
    expect(colecta.status).toBe("ACTIVE");

    const mala = await readResponse(
      rutas.colectas.POST(buildRequest(org, collectionData("x", { title: "" }))),
    );
    expect(mala.estado).toBe(400);

    const publica = await readResponse(
      rutas.colecta.GET(buildRequest(null), withKey(colecta.slug)),
    );
    expect(publica.datos).toMatchObject({
      title: "Viaje a la playa",
      isOwner: false,
    });
    expect(JSON.stringify(publica.datos)).not.toContain("@ejemplo.test");

    const editada = await readResponse(
      rutas.colecta.PATCH(buildRequest(org, { goalUsd: "200" }), withKey(colecta.id)),
    );
    expect(editada.datos.goalUsd).toBe(200_000_000);
  });

  it("guarda entre cuántos se reparte y calcula la cuota", async () => {
    const org = createPerson();
    const datos = collectionData(org.wallet.publicKey.toBase58(), { splitCount: "3" });
    const creada = await readResponse(rutas.colectas.POST(buildRequest(org, datos)));
    expect(creada.datos).toMatchObject({ splitCount: 3, shareUsdc: "33.34" });
    const sin = await readResponse(
      rutas.colecta.PATCH(buildRequest(org, { splitCount: "" }), withKey(creada.datos.id)),
    );
    expect(sin.datos).toMatchObject({ splitCount: null, shareUsdc: null });
  });

  it("solo deja modificar a quien organiza, y no acepta totales", async () => {
    const { org, ana, colecta } = await setupScenario();
    for (const handler of [rutas.colecta.PATCH, rutas.colecta.DELETE]) {
      const r = await readResponse(handler(buildRequest(ana, { title: "Mía" }), withKey(colecta.id)));
      expect(r.estado).toBe(403);
    }
    const trampa = await readResponse(
      rutas.colecta.PATCH(buildRequest(org, { totalUsdc: 999 }), withKey(colecta.id)),
    );
    expect(trampa.estado).toBe(400);
    expect(
      (await readResponse(rutas.colecta.GET(buildRequest(null), withKey(colecta.id)))).datos
        .totalUsdc,
    ).toBe(0);
  });

  it("aporta USDC: prepara, exige firma propia y verifica antes de sumar", async () => {
    const { org, ana, colecta } = await setupScenario();
    const { datos: preparado, estado: codigo } = await contribute(ana, colecta.id);
    expect(codigo).toBe(201);
    const id = preparado.contributionId;
    const referencia = await referenceOf(id);

    const ajena = await confirm(ana, {
      contributionId: id,
      signedTransaction: preparado.transaction, // sin firmar
    });
    expect(ajena.estado).toBe(400);
    expect(cadena.enviadas).toHaveLength(0);

    const firmada = signBase64(preparado.transaction, ana.wallet);
    const enviado = await confirm(ana, {
      contributionId: id,
      signedTransaction: firmada,
    });
    expect(enviado.datos.status).toBe("PENDING");
    expect(cadena.enviadas).toHaveLength(1);

    mockExecuted(
      await signatureOf(firmada),
      ana.wallet.publicKey,
      org.wallet.publicKey,
      referencia,
      25_000_000,
    );
    // Repetir la confirmación es inocuo: no suma dos veces.
    for (let i = 0; i < 3; i++) {
      const r = await confirm(ana, {
        contributionId: id,
        signedTransaction: firmada,
      });
      expect(r.datos).toMatchObject({
        status: "CONFIRMED",
        outputUsdc: 25_000_000,
      });
    }
    const resumen = await readResponse(
      rutas.resumen.GET(buildRequest(null), withKey(colecta.slug)),
    );
    expect(resumen.datos.collection).toMatchObject({
      totalUsdc: 25_000_000,
      participants: 1,
    });

    const propio = await readResponse(rutas.aportes.GET(buildRequest(ana)));
    expect(propio.datos).toHaveLength(1);
    const panel = await readResponse(rutas.panel.GET(buildRequest(org)));
    expect(panel.datos).toMatchObject({
      totalUsdc: 25_000_000,
      participants: 1,
      active: 1,
    });

    // Con aportes ya no se puede borrar ni desviar el dinero.
    const borrar = await readResponse(
      rutas.colecta.DELETE(buildRequest(org), withKey(colecta.id)),
    );
    expect(borrar.estado).toBe(409);
    const desviar = await readResponse(
      rutas.colecta.PATCH(
        buildRequest(org, {
          organizerWallet: Keypair.generate().publicKey.toBase58(),
        }),
        withKey(colecta.id),
      ),
    );
    expect(desviar.estado).toBe(409);
  });

  it("aporta con la wallet instalada en vez de la de la cuenta", async () => {
    const { org, ana, colecta } = await setupScenario();
    const movil = Keypair.generate();
    const { datos, estado: codigo } = await contribute(ana, colecta.id, {
      payerWallet: movil.publicKey.toBase58(),
    });
    expect(codigo).toBe(201);
    const firmada = signBase64(datos.transaction, movil);
    mockExecuted(
      await signatureOf(firmada),
      movil.publicKey,
      org.wallet.publicKey,
      await referenceOf(datos.contributionId),
      25_000_000,
    );
    const r = await confirm(ana, {
      contributionId: datos.contributionId,
      signedTransaction: firmada,
    });
    expect(r.datos).toMatchObject({
      status: "CONFIRMED",
      payerWallet: movil.publicKey.toBase58(),
    });
  });

  it("no confirma si llegó menos de lo acordado", async () => {
    const { org, ana, colecta } = await setupScenario();
    const { datos } = await contribute(ana, colecta.id);
    const firmada = signBase64(datos.transaction, ana.wallet);
    mockExecuted(
      await signatureOf(firmada),
      ana.wallet.publicKey,
      org.wallet.publicKey,
      await referenceOf(datos.contributionId),
      1,
    );
    const r = await confirm(ana, {
      contributionId: datos.contributionId,
      signedTransaction: firmada,
    });
    expect(r.datos.status).toBe("FAILED");
    expect((await db().collection.findFirstOrThrow()).totalUsdc).toBe(BigInt(0));
  });

  it("marca como fallido lo que caducó y no toca aportes ajenos", async () => {
    const { ana, colecta } = await setupScenario();
    const { datos } = await contribute(ana, colecta.id);
    const id = datos.contributionId;
    const otra = createPerson();
    expect((await confirm(otra, { contributionId: id })).estado).toBe(404);
    expect((await confirm(ana, { contributionId: id })).datos.status).toBe(
      "PENDING",
    );
    estado.altura = 101;
    expect((await confirm(ana, { contributionId: id })).datos.status).toBe(
      "FAILED",
    );
  });

  it("una firma no puede contarse en dos aportes", async () => {
    const { org, ana, colecta } = await setupScenario();
    const uno = (await contribute(ana, colecta.id)).datos;
    const firmada = signBase64(uno.transaction, ana.wallet);
    const firma = await signatureOf(firmada);
    mockExecuted(
      firma,
      ana.wallet.publicKey,
      org.wallet.publicKey,
      await referenceOf(uno.contributionId),
      25_000_000,
    );
    await confirm(ana, {
      contributionId: uno.contributionId,
      signedTransaction: firmada,
    });

    const dos = (await contribute(ana, colecta.id)).datos;
    const repetida = await confirm(ana, {
      contributionId: dos.contributionId,
      signedTransaction: firmada,
    });
    expect(repetida.estado).toBe(400);
    await expect(
      db().contribution.update({
        where: { id: dos.contributionId },
        data: { transactionSignature: firma },
      }),
    ).rejects.toThrow();
    expect((await db().collection.findFirstOrThrow()).totalUsdc).toBe(
      BigInt(25_000_000),
    );
  });

  it("pago por QR: se detecta por la referencia, incluso repetido", async () => {
    const { org, ana, colecta } = await setupScenario();
    const { datos } = await contribute(ana, colecta.id, { method: "qr" });
    expect(datos.payUrl).toContain(`amount=25&spl-token=${USDC}&reference=`);
    const referencia = await referenceOf(datos.contributionId);
    const movil = Keypair.generate().publicKey;
    mockExecuted("firma-qr-1", movil, org.wallet.publicKey, referencia, 25_000_000);
    cadena.porReferencia.set(referencia, ["firma-qr-1"]);

    const readSummary = () => readResponse(rutas.resumen.GET(buildRequest(null), withKey(colecta.id)));
    expect((await readSummary()).datos.collection.totalUsdc).toBe(25_000_000);
    expect((await readSummary()).datos.collection.totalUsdc).toBe(25_000_000);

    mockExecuted("firma-qr-2", movil, org.wallet.publicKey, referencia, 5_000_000);
    cadena.porReferencia.set(referencia, ["firma-qr-2", "firma-qr-1"]);
    expect((await readSummary()).datos.collection.totalUsdc).toBe(30_000_000);
  });

  it("un envío de SOL sin cambio no suma nada", async () => {
    const { org, colecta } = await setupScenario();
    const { getCollectionReference } = await import("@/lib/solana/pay");
    const referencia = getCollectionReference(colecta.id);
    const movil = Keypair.generate().publicKey;
    // El organizador no recibe USDC.
    mockExecuted("firma-sol", movil, org.wallet.publicKey, referencia, 0);
    cadena.porReferencia.set(referencia, ["firma-sol"]);
    const { datos } = await readResponse(
      rutas.resumen.GET(buildRequest(null), withKey(colecta.id)),
    );
    expect(datos.collection.totalUsdc).toBe(0);
    expect(datos.contributions).toHaveLength(0);
  });

  it("pago sin cuenta: se suma una sola vez", async () => {
    const { org, colecta } = await setupScenario();
    const { getCollectionReference } = await import("@/lib/solana/pay");
    const referencia = getCollectionReference(colecta.id);
    const movil = Keypair.generate().publicKey;
    mockExecuted("firma-comp-1", movil, org.wallet.publicKey, referencia, 7_000_000);
    cadena.porReferencia.set(referencia, ["firma-comp-1"]);
    const readSummary = () =>
      readResponse(rutas.resumen.GET(buildRequest(null), withKey(colecta.id)));
    await readSummary();
    const { datos } = await readSummary();
    expect(datos.collection.totalUsdc).toBe(7_000_000);
    expect(datos.contributions).toHaveLength(1);
    expect(datos.contributions[0].contributorName).toBeNull();
    const propio = await readResponse(rutas.aportes.GET(buildRequest(org)));
    expect(propio.datos).toHaveLength(0);
  });

  it("pago con wallet sin cuenta: arma la transacción con la referencia", async () => {
    const { org, colecta } = await setupScenario();
    const movil = Keypair.generate();
    const pedir = (account: string) =>
      readResponse(
        rutas.pagar.POST(buildRequest({ token: "" }, { account, amount: "5" }), withKey(colecta.id)),
      );
    expect((await pedir(org.wallet.publicKey.toBase58())).estado).toBe(409);
    const { datos, estado: codigo } = await pedir(movil.publicKey.toBase58());
    expect(codigo).toBe(200);
    const tx = VersionedTransaction.deserialize(Buffer.from(datos.transaction, "base64"));
    const { getCollectionReference } = await import("@/lib/solana/pay");
    expect(tx.message.staticAccountKeys.map(String)).toContain(
      getCollectionReference(colecta.id),
    );

    // Como la pide una wallet: el monto en el enlace y solo `account` en el cuerpo.
    const peticion = new Request("https://prueba/pay?amount=5", {
      method: "POST",
      body: JSON.stringify({ account: movil.publicKey.toBase58() }),
    });
    const r = await rutas.pagar.POST(peticion, withKey(colecta.id));
    expect(r.headers.get("access-control-allow-origin")).toBe("*");
    expect(await r.json()).toMatchObject({ message: "Viaje a la playa" });
  });

  it("no acepta aportes en colectas cerradas o vencidas, ni del organizador", async () => {
    const { org, ana, colecta } = await setupScenario();
    expect((await contribute(org, colecta.id)).estado).toBe(409);
    await db().collection.update({
      where: { id: colecta.id },
      data: { deadline: new Date(Date.now() - 1000) },
    });
    expect((await contribute(ana, colecta.id)).estado).toBe(409);
    await db().collection.update({
      where: { id: colecta.id },
      data: { deadline: new Date(Date.now() + 1e8) },
    });
    await readResponse(rutas.colecta.PATCH(buildRequest(org, { closed: true }), withKey(colecta.id)));
    expect((await contribute(ana, colecta.id)).estado).toBe(409);
    expect((await contribute(ana, colecta.id, { method: "qr" })).estado).toBe(409);
  });

  it("avisa si el saldo no alcanza y no registra nada", async () => {
    const { ana, colecta } = await setupScenario();
    cadena.simulacion = { InstructionError: [0, "x"] };
    const r = await contribute(ana, colecta.id);
    expect(r.estado).toBe(409);
    expect(r.datos.error).toMatch(/balance/);
    expect(await db().contribution.count()).toBe(0);
  });

  it("borra una colecta sin aportes", async () => {
    const { org, colecta } = await setupScenario();
    const r = await readResponse(rutas.colecta.DELETE(buildRequest(org), withKey(colecta.id)));
    expect(r.estado).toBe(200);
    expect(await db().collection.count()).toBe(0);
  });

  it("CoinGecko: cachea, guarda el historial y no altera cotizaciones pasadas", async () => {
    const a = await readResponse(rutas.precio.GET());
    await readResponse(rutas.precio.GET());
    expect(a.datos).toMatchObject({ usd: 150, source: "coingecko" });
    expect(cadena.consultasPrecio).toBe(1);
    expect(await db().priceSnapshot.count()).toBe(1);

    const { ana, colecta } = await setupScenario();
    const cotizacion = await readResponse(
      rutas.cotizar.POST(
        buildRequest(ana, { collectionId: colecta.id, token: "SOL", amount: "0.5" }),
      ),
    );
    expect(cotizacion.datos).toMatchObject({
      estimatedUsd: 75_000_000,
      // En devnet manda el precio del pool (100), no el de mercado (150).
      estimatedUsdc: expect.closeTo(49_975_000, -2),
      available: true,
    });
  });

  it("SOL a USDC (mainnet simulada): guarda precio y registra lo recibido", async () => {
    process.env.SOLANA_NETWORK = "mainnet-beta";
    process.env.ALLOW_MAINNET = "true";
    cadena.precio = 100;
    const { org, ana, colecta } = await setupScenario();
    cadena.swap = () =>
      buildTestSwap(
        ana.wallet.publicKey,
        org.wallet.publicKey,
        new PublicKey(USDC_MAINNET),
      );
    const { datos, estado: codigo } = await contribute(ana, colecta.id, {
      token: "SOL",
      amount: "0.1",
    });
    expect(codigo).toBe(201);
    expect(datos.quote).toMatchObject({
      estimatedUsd: 10_000_000,
      minOutputUsdc: 9_950_000,
    });

    const firmada = signBase64(datos.transaction, ana.wallet);
    mockExecuted(
      await signatureOf(firmada),
      ana.wallet.publicKey,
      org.wallet.publicKey,
      await referenceOf(datos.contributionId),
      9_980_000,
      USDC_MAINNET,
    );
    const r = await confirm(ana, {
      contributionId: datos.contributionId,
      signedTransaction: firmada,
    });
    expect(r.datos).toMatchObject({
      status: "CONFIRMED",
      inputToken: "SOL",
      inputAmount: 100_000_000,
      outputUsdc: 9_980_000,
      referencePriceUsd: 100,
    });
    expect((await db().swapRecord.findFirstOrThrow()).outputAmount).toBe(
      BigInt(9_980_000),
    );

    // Los totales de mainnet no se mezclan con los de devnet.
    process.env.SOLANA_NETWORK = "devnet";
    const resumen = await readResponse(
      rutas.resumen.GET(buildRequest(null), withKey(colecta.id)),
    );
    expect(resumen.datos.contributions).toHaveLength(0);
  });

  it("si el cambio falla en la simulación, no culpa al saldo", async () => {
    process.env.SOLANA_NETWORK = "mainnet-beta";
    process.env.ALLOW_MAINNET = "true";
    cadena.precio = 100;
    cadena.simulacion = { InstructionError: [6, { Custom: 17 }] };
    vi.spyOn(Connection.prototype, "getBalance").mockResolvedValue(1e9);
    const { org, ana, colecta } = await setupScenario();
    cadena.swap = () =>
      buildTestSwap(
        ana.wallet.publicKey,
        org.wallet.publicKey,
        new PublicKey(USDC_MAINNET),
      );
    const r = await contribute(ana, colecta.id, { token: "SOL", amount: "0.1" });
    expect(r.datos.error).toMatch(/SOL to USDC swap failed/);
    expect(await db().contribution.count()).toBe(0);
  });

  it("si la ruta falla, pide otra sin ese mercado", async () => {
    process.env.SOLANA_NETWORK = "mainnet-beta";
    process.env.ALLOW_MAINNET = "true";
    cadena.precio = 100;
    vi.spyOn(Connection.prototype, "getBalance").mockResolvedValue(1e9);
    const simulate = vi.spyOn(Connection.prototype, "simulateTransaction");
    simulate
      .mockResolvedValueOnce({ value: { err: "congelada" } } as never)
      .mockResolvedValue({ value: { err: null } } as never);
    const { org, ana, colecta } = await setupScenario();
    cadena.swap = () => ({
      ...buildTestSwap(
        ana.wallet.publicKey,
        org.wallet.publicKey,
        new PublicKey(USDC_MAINNET),
      ),
      routePlan: [{ swapInfo: { label: "MercadoRoto" } }],
    });
    const r = await contribute(ana, colecta.id, { token: "SOL", amount: "0.1" });
    expect(r.estado).toBe(201);
    const urls = vi.mocked(fetch).mock.calls.map((c) => String(c[0]));
    expect(urls.at(-1)).toContain("excludeDexes=MercadoRoto");
  }, 15_000);

  it("rechaza una cotización muy inferior al precio de referencia", async () => {
    process.env.SOLANA_NETWORK = "mainnet-beta";
    process.env.ALLOW_MAINNET = "true";
    cadena.precio = 200; // la referencia vale el doble de lo que ofrece el swap
    const { org, ana, colecta } = await setupScenario();
    cadena.swap = () =>
      buildTestSwap(
        ana.wallet.publicKey,
        org.wallet.publicKey,
        new PublicKey(USDC_MAINNET),
      );
    const r = await contribute(ana, colecta.id, { token: "SOL", amount: "0.1" });
    expect(r.estado).toBe(409);
  });

  it("importa una colecta local una sola vez", async () => {
    const org = createPerson();
    const local = {
      ...collectionData(org.wallet.publicKey.toBase58()),
      legacyReference: Keypair.generate().publicKey.toBase58(),
    };
    const uno = await readResponse(rutas.importar.POST(buildRequest(org, local)));
    const dos = await readResponse(rutas.importar.POST(buildRequest(org, local)));
    expect(dos.datos.id).toBe(uno.datos.id);
    expect(await db().collection.count()).toBe(1);
  });
});
