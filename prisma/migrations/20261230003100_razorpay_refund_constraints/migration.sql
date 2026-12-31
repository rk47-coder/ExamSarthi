ALTER TABLE "CreditTransaction" DROP CONSTRAINT "CreditTransaction_kind_fields";
ALTER TABLE "CreditTransaction" ADD CONSTRAINT "CreditTransaction_kind_fields" CHECK (
  ("kind" = 'PURCHASE' AND "source" = 'PAID' AND "delta" > 0 AND "grantId" IS NOT NULL AND "reservationId" IS NULL) OR
  ("kind" = 'GENERATION' AND "delta" = -1 AND "reservationId" IS NOT NULL) OR
  ("kind" = 'REFUND' AND "source" = 'PAID' AND "delta" < 0 AND "grantId" IS NOT NULL AND "reservationId" IS NULL)
);
CREATE UNIQUE INDEX "CreditTransaction_one_refund_per_grant" ON "CreditTransaction" ("grantId") WHERE "kind" = 'REFUND';
ALTER TABLE "PlusPayment" ADD CONSTRAINT "PlusPayment_gateway_snapshot" CHECK (
  "mode" IS NULL OR (
    "amountPaise" = 4900 AND "currency" = 'INR' AND "requestKey" IS NOT NULL AND
    "creditQuantity" IS NOT NULL AND "creditQuantity" > 0 AND "validityDays" IS NOT NULL AND "validityDays" > 0 AND
    "refundedPaise" BETWEEN 0 AND "amountPaise"
  )
);
