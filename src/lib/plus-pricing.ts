import "server-only";

function positiveInteger(name: string, fallback: number) {
  const raw = process.env[name];
  if (!raw?.trim()) return fallback;
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value <= 0 || value > 2_147_483_647) throw new Error(`Invalid ${name}`);
  return value;
}

export function getPlusOffer() {
  const pricePaise = positiveInteger("PLUS_PRICE_IN_PAISE", 4900);
  return {
    pricePaise,
    priceLabel: new Intl.NumberFormat("en-IN", {
      style: "currency", currency: "INR", minimumFractionDigits: 0, maximumFractionDigits: 2,
    }).format(pricePaise / 100),
    credits: positiveInteger("PLUS_CREDITS", 100),
    validityDays: positiveInteger("PLUS_VALIDITY_DAYS", 30),
  };
}
