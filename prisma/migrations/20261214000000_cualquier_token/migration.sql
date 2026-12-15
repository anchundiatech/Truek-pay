-- Aportes en cualquier token: el símbolo pasa a ser texto y se guardan sus decimales.
ALTER TABLE "Contribution" ALTER COLUMN "inputToken" TYPE TEXT USING "inputToken"::text;
ALTER TABLE "Contribution" ADD COLUMN "inputDecimals" INTEGER;
-- Los pagos al QR compartido de una colecta no tienen cuenta asociada.
ALTER TABLE "Contribution" ALTER COLUMN "userId" DROP NOT NULL;
DROP TYPE "Token";
