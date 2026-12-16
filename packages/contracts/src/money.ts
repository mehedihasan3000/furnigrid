import { z } from "zod";

/**
 * The MVP sells in Pakistani Rupees only, but currency is carried explicitly
 * so a future market does not require a schema migration.
 */
export const CURRENCY = "PKR" as const;

export const currencySchema = z.literal(CURRENCY);

/** Money is always integer paisa: 1 PKR = 100 paisa. Never a float. */
export const moneySchema = z.object({
  currency: currencySchema,
  amountMinor: z.number().int().nonnegative(),
});

export type Money = z.infer<typeof moneySchema>;

/**
 * A signed money delta. Option adjustments may be negative (a cheaper finish),
 * which a base price must never be.
 */
export const moneyDeltaSchema = z.object({
  currency: currencySchema,
  amountMinor: z.number().int(),
});

export type MoneyDelta = z.infer<typeof moneyDeltaSchema>;

export const minorUnitsSchema = z.number().int();

/** Server-side and UI formatting must agree exactly. */
export function formatPkr(amountMinor: number): string {
  return new Intl.NumberFormat("en-PK", {
    style: "currency",
    currency: CURRENCY,
    currencyDisplay: "code",
    maximumFractionDigits: 0,
  }).format(amountMinor / 100);
}
