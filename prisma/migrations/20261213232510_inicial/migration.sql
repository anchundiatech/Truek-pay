-- CreateEnum
CREATE TYPE "CollectionStatus" AS ENUM ('ACTIVE', 'COMPLETED', 'EXPIRED', 'CLOSED');

-- CreateEnum
CREATE TYPE "ContributionStatus" AS ENUM ('PENDING', 'CONFIRMED', 'FAILED');

-- CreateEnum
CREATE TYPE "Token" AS ENUM ('SOL', 'USDC');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "privyUserId" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "walletAddress" TEXT,
    "displayName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Collection" (
    "id" TEXT NOT NULL,
    "creatorId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "imageUrl" TEXT,
    "goalUsd" BIGINT NOT NULL,
    "totalUsdc" BIGINT NOT NULL DEFAULT 0,
    "organizerWallet" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "status" "CollectionStatus" NOT NULL DEFAULT 'ACTIVE',
    "deadline" TIMESTAMP(3) NOT NULL,
    "legacyReference" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Collection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Contribution" (
    "id" TEXT NOT NULL,
    "collectionId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "network" TEXT NOT NULL,
    "inputToken" "Token" NOT NULL,
    "inputAmount" BIGINT NOT NULL,
    "referencePriceUsd" DECIMAL(20,8),
    "quotedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "estimatedUsd" BIGINT NOT NULL,
    "minOutputUsdc" BIGINT NOT NULL,
    "outputUsdc" BIGINT,
    "reference" TEXT NOT NULL,
    "payerWallet" TEXT,
    "transactionSignature" TEXT,
    "lastValidBlockHeight" BIGINT,
    "status" "ContributionStatus" NOT NULL DEFAULT 'PENDING',
    "failureReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "confirmedAt" TIMESTAMP(3),

    CONSTRAINT "Contribution_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PriceSnapshot" (
    "id" TEXT NOT NULL,
    "tokenId" TEXT NOT NULL,
    "currency" TEXT NOT NULL,
    "price" DECIMAL(20,8) NOT NULL,
    "source" TEXT NOT NULL,
    "fetchedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PriceSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SwapRecord" (
    "id" TEXT NOT NULL,
    "contributionId" TEXT NOT NULL,
    "inputMint" TEXT NOT NULL,
    "outputMint" TEXT NOT NULL,
    "inputAmount" BIGINT NOT NULL,
    "outputAmount" BIGINT,
    "transactionSignature" TEXT,
    "status" "ContributionStatus" NOT NULL DEFAULT 'PENDING',

    CONSTRAINT "SwapRecord_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_privyUserId_key" ON "User"("privyUserId");

-- CreateIndex
CREATE INDEX "User_walletAddress_idx" ON "User"("walletAddress");

-- CreateIndex
CREATE UNIQUE INDEX "Collection_slug_key" ON "Collection"("slug");

-- CreateIndex
CREATE INDEX "Collection_creatorId_createdAt_idx" ON "Collection"("creatorId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Collection_creatorId_legacyReference_key" ON "Collection"("creatorId", "legacyReference");

-- CreateIndex
CREATE UNIQUE INDEX "Contribution_transactionSignature_key" ON "Contribution"("transactionSignature");

-- CreateIndex
CREATE INDEX "Contribution_collectionId_status_idx" ON "Contribution"("collectionId", "status");

-- CreateIndex
CREATE INDEX "Contribution_userId_createdAt_idx" ON "Contribution"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "Contribution_reference_idx" ON "Contribution"("reference");

-- CreateIndex
CREATE INDEX "PriceSnapshot_tokenId_currency_fetchedAt_idx" ON "PriceSnapshot"("tokenId", "currency", "fetchedAt");

-- CreateIndex
CREATE UNIQUE INDEX "SwapRecord_contributionId_key" ON "SwapRecord"("contributionId");

-- CreateIndex
CREATE UNIQUE INDEX "SwapRecord_transactionSignature_key" ON "SwapRecord"("transactionSignature");

-- AddForeignKey
ALTER TABLE "Collection" ADD CONSTRAINT "Collection_creatorId_fkey" FOREIGN KEY ("creatorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Contribution" ADD CONSTRAINT "Contribution_collectionId_fkey" FOREIGN KEY ("collectionId") REFERENCES "Collection"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Contribution" ADD CONSTRAINT "Contribution_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SwapRecord" ADD CONSTRAINT "SwapRecord_contributionId_fkey" FOREIGN KEY ("contributionId") REFERENCES "Contribution"("id") ON DELETE CASCADE ON UPDATE CASCADE;
