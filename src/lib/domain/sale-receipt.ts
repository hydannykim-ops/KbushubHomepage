const MAX_AMOUNT = 5_000_000_000;

export type SaleReceipt = {
  sale: number | null;
  vat: number | null;
};

function readAmount(part: string): number | null {
  if (!/^\d+(\.\d+)?$/.test(part)) return null;
  const value = Number(part);
  if (!Number.isFinite(value) || value < 0 || value > MAX_AMOUNT) return null;
  return value;
}

/** `1200` is the sale. `1200/800` is the sale plus the VAT receipt amount. */
export function parseSaleReceipt(value: unknown): { ok: true; value: SaleReceipt } | { ok: false } {
  if (value == null || value === "") return { ok: true, value: { sale: null, vat: null } };
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value < 0 || value > MAX_AMOUNT) return { ok: false };
    return { ok: true, value: { sale: value, vat: null } };
  }
  const raw = String(value).replace(/,/g, "").replace(/\s+/g, "");
  if (!raw) return { ok: true, value: { sale: null, vat: null } };
  const parts = raw.split("/");
  if (parts.length > 2) return { ok: false };
  const sale = readAmount(parts[0] ?? "");
  if (sale == null) return { ok: false };
  if (parts.length === 1) return { ok: true, value: { sale, vat: null } };
  const vat = readAmount(parts[1] ?? "");
  if (vat == null) return { ok: false };
  return { ok: true, value: { sale, vat } };
}

export function formatSaleReceipt(sale: number | null | undefined, vat: number | null | undefined): string {
  if (sale == null) return "";
  if (vat == null) return String(sale);
  return `${sale}/${vat}`;
}
