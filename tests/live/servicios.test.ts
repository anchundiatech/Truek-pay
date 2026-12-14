// Contra los servicios reales, solo lectura: no firma ni envía nada.
//   PRUEBAS_EN_VIVO=1 pnpm test tests/live
import { Connection, Keypair, PublicKey, VersionedTransaction } from "@solana/web3.js";
import { describe, expect, it } from "vitest";
import { getMarkets, prepareSwap } from "@/lib/jupiter";
import { retryUntilSimulates } from "@/lib/solana/reintentos";
import { USDC_OFICIAL } from "@/lib/server/config";
import {
  compileTransaction,
  getAssociatedAccount,
  buildSwapInstructions,
} from "@/lib/solana/transacciones";

describe.skipIf(!process.env.PRUEBAS_EN_VIVO)("en vivo", () => {
  it(
    "Jupiter: el cambio real pasa la validación y simula en mainnet",
    async () => {
      // Wallet pública con SOL y su cuenta de USDC sin congelar; solo se
      // simula, sin firmar.
      const usuario = new PublicKey(
        "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM",
      );
      const organizador = Keypair.generate().publicKey;
      const referencia = Keypair.generate().publicKey;
      const usdcMint = new PublicKey(USDC_OFICIAL["mainnet-beta"]);
      const destino = getAssociatedAccount(organizador, usdcMint);
      const rpc = new Connection("https://api.mainnet-beta.solana.com");
      const { swap, value, viable } = await retryUntilSimulates(async (excluir) => {
        const swap = await prepareSwap({
          lamports: BigInt(20_000_000),
          usdcMint: usdcMint.toBase58(),
          usuario: usuario.toBase58(),
          cuentaDestino: destino.toBase58(),
          excluir,
        });
        const instrucciones = buildSwapInstructions({
          swap,
          usuario,
          organizador,
          usdcMint,
          referencia,
        });
        const { transaccion } = await compileTransaction(
          rpc,
          usuario,
          instrucciones,
          swap.addressesByLookupTableAddress ?? {},
        );
        const bytes = Buffer.from(transaccion, "base64");
        expect(bytes.length).toBeLessThanOrEqual(1232);
        const { value } = await rpc.simulateTransaction(
          VersionedTransaction.deserialize(bytes),
          {
            sigVerify: false,
            accounts: { encoding: "base64", addresses: [destino.toBase58()] },
          },
        );
        if (value.err) {
          const causa = value.logs?.filter((l) => /Error|failed|frozen/i.test(l));
          console.log(`ruta fallida: ${getMarkets(swap)}`, causa?.slice(0, 3));
        }
        return {
          swap,
          value,
          viable: !value.err,
          mercados: getMarkets(swap),
        };
      });
      expect(viable).toBe(true);
      expect(value.err, value.logs?.join("\n")).toBeNull();
      const cuenta = Buffer.from(value.accounts![0]!.data[0], "base64");
      const recibido = cuenta.readBigUInt64LE(64);
      console.log(`USDC que llegaría al organizador: ${recibido}`);
      expect(recibido).toBeGreaterThanOrEqual(BigInt(swap.otherAmountThreshold));
    },
    60_000,
  );
});
