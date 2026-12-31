-- CreateEnum
CREATE TYPE "CreditSource" AS ENUM ('FREE', 'PAID');

-- CreateEnum
CREATE TYPE "ReservationStatus" AS ENUM ('RESERVED', 'CONSUMED', 'RELEASED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "CreditEvent" AS ENUM ('PURCHASE', 'GENERATION');

-- CreateTable
CREATE TABLE "PlusPayment" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "providerReference" TEXT NOT NULL,
    "amountPaise" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "verifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PlusPayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaidCreditGrant" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "issued" INTEGER NOT NULL,
    "remaining" INTEGER NOT NULL,
    "purchasedAt" TIMESTAMP(3) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PaidCreditGrant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CreditReservation" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "source" "CreditSource" NOT NULL,
    "freeDay" TIMESTAMP(3),
    "grantId" TEXT,
    "status" "ReservationStatus" NOT NULL DEFAULT 'RESERVED',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CreditReservation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CreditTransaction" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" "CreditEvent" NOT NULL,
    "source" "CreditSource" NOT NULL,
    "delta" INTEGER NOT NULL,
    "grantId" TEXT,
    "reservationId" TEXT,
    "studyId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CreditTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PlusPayment_providerReference_key" ON "PlusPayment"("providerReference");

-- CreateIndex
CREATE INDEX "PlusPayment_userId_idx" ON "PlusPayment"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "PaidCreditGrant_paymentId_key" ON "PaidCreditGrant"("paymentId");

-- CreateIndex
CREATE INDEX "PaidCreditGrant_userId_expiresAt_idx" ON "PaidCreditGrant"("userId", "expiresAt");

-- CreateIndex
CREATE INDEX "CreditReservation_userId_status_expiresAt_idx" ON "CreditReservation"("userId", "status", "expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "CreditTransaction_reservationId_key" ON "CreditTransaction"("reservationId");

-- CreateIndex
CREATE INDEX "CreditTransaction_userId_createdAt_idx" ON "CreditTransaction"("userId", "createdAt");

-- AddForeignKey
ALTER TABLE "PlusPayment" ADD CONSTRAINT "PlusPayment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaidCreditGrant" ADD CONSTRAINT "PaidCreditGrant_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaidCreditGrant" ADD CONSTRAINT "PaidCreditGrant_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "PlusPayment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CreditReservation" ADD CONSTRAINT "CreditReservation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CreditReservation" ADD CONSTRAINT "CreditReservation_grantId_fkey" FOREIGN KEY ("grantId") REFERENCES "PaidCreditGrant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CreditTransaction" ADD CONSTRAINT "CreditTransaction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CreditTransaction" ADD CONSTRAINT "CreditTransaction_grantId_fkey" FOREIGN KEY ("grantId") REFERENCES "PaidCreditGrant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CreditTransaction" ADD CONSTRAINT "CreditTransaction_reservationId_fkey" FOREIGN KEY ("reservationId") REFERENCES "CreditReservation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


ALTER TABLE "PlusPayment" ADD CONSTRAINT "PlusPayment_positive_amount" CHECK ("amountPaise" > 0);
ALTER TABLE "PaidCreditGrant" ADD CONSTRAINT "PaidCreditGrant_bounds" CHECK ("issued" > 0 AND "remaining" BETWEEN 0 AND "issued" AND "expiresAt" > "purchasedAt");
ALTER TABLE "CreditReservation" ADD CONSTRAINT "CreditReservation_source_fields" CHECK (
  ("source" = 'FREE' AND "freeDay" IS NOT NULL AND "grantId" IS NULL) OR
  ("source" = 'PAID' AND "freeDay" IS NULL AND "grantId" IS NOT NULL)
);
ALTER TABLE "CreditTransaction" ADD CONSTRAINT "CreditTransaction_kind_fields" CHECK (
  ("kind" = 'PURCHASE' AND "source" = 'PAID' AND "delta" > 0 AND "grantId" IS NOT NULL AND "reservationId" IS NULL) OR
  ("kind" = 'GENERATION' AND "delta" = -1 AND "reservationId" IS NOT NULL)
);
CREATE UNIQUE INDEX "CreditTransaction_one_purchase_per_grant" ON "CreditTransaction" ("grantId") WHERE "kind" = 'PURCHASE';
