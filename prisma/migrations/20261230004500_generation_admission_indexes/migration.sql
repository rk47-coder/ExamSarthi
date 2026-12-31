CREATE INDEX "CreditReservation_userId_createdAt_idx" ON "CreditReservation" ("userId", "createdAt");
CREATE INDEX "CreditReservation_status_expiresAt_idx" ON "CreditReservation" ("status", "expiresAt");
CREATE INDEX "CreditReservation_createdAt_idx" ON "CreditReservation" ("createdAt");
