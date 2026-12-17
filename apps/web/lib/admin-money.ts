/**
 * Admin forms collect PKR amounts as whole rupees (optionally with two paisa
 * decimals) and the API only ever accepts integer paisa. Parsing works on the
 * digit strings so no floating-point arithmetic touches money.
 */

/** 12000000 -> "120000"; 185000 -> "1850"; -150 -> "-1.50". */
export function paisaToRupeeInput(amountMinor: number): string {
  const sign = amountMinor < 0 ? "-" : "";
  const absolute = Math.abs(amountMinor);
  const rupees = Math.floor(absolute / 100);
  const paisa = absolute % 100;
  return paisa === 0 ? `${sign}${rupees}` : `${sign}${rupees}.${String(paisa).padStart(2, "0")}`;
}

/** "120000" -> 12000000; "1.50" -> 150; rejects anything non-numeric. */
export function parseRupeesToPaisa(input: string): number | null {
  const trimmed = input.trim();
  const match = /^(-?)(\d{1,9})(?:\.(\d{1,2}))?$/.exec(trimmed);
  if (!match) return null;

  const sign = match[1] ?? "";
  const rupees = Number(match[2]);
  const paisa = Number(((match[3] ?? "") + "00").slice(0, 2));
  if (!Number.isSafeInteger(rupees) || !Number.isSafeInteger(paisa)) return null;

  const total = rupees * 100 + paisa;
  if (!Number.isSafeInteger(total)) return null;
  return sign === "-" && total !== 0 ? -total : total;
}
