-- CreateEnum
CREATE TYPE "PaymentState" AS ENUM ('CREATING', 'PENDING', 'FAILED', 'CANCELLED', 'CAPTURED', 'REFUNDED', 'REVIEW');

-- CreateEnum
CREATE TYPE "PaymentMode" AS ENUM ('TEST', 'LIVE');

-- AlterEnum
ALTER TYPE "CreditEvent" ADD VALUE 'REFUND';

-- AlterTable
ALTER TABLE "PlusPayment" ADD COLUMN     "creditQuantity" INTEGER,
ADD COLUMN     "lastCheckedAt" TIMESTAMP(3),
ADD COLUMN     "mode" "PaymentMode",
ADD COLUMN     "razorpayOrderId" TEXT,
ADD COLUMN     "razorpayPaymentId" TEXT,
ADD COLUMN     "refundedPaise" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "requestKey" TEXT,
ADD COLUMN     "reviewReason" TEXT,
ADD COLUMN     "state" "PaymentState" NOT NULL DEFAULT 'PENDING',
ADD COLUMN     "validityDays" INTEGER;

-- AlterTable
ALTER TABLE "PaidCreditGrant" ADD COLUMN     "revokedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "RazorpayWebhookEvent" (
    "id" TEXT NOT NULL,
    "providerId" TEXT,
    "eventType" TEXT NOT NULL,
    "processedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RazorpayWebhookEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PlusPayment_razorpayOrderId_key" ON "PlusPayment"("razorpayOrderId");

-- CreateIndex
CREATE UNIQUE INDEX "PlusPayment_razorpayPaymentId_key" ON "PlusPayment"("razorpayPaymentId");

-- CreateIndex
CREATE UNIQUE INDEX "PlusPayment_userId_requestKey_key" ON "PlusPayment"("userId", "requestKey");


