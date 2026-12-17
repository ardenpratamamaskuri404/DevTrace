export interface LineItem {
  readonly sku: string;
  readonly unitPriceCents: number;
  readonly quantity: number;
}

export function calculateSubtotal(items: readonly LineItem[]): number {
  return items.reduce((sum, item) => sum + item.unitPriceCents * item.quantity, 0);
}

export function applyDiscount(subtotalCents: number, percentOff: number): number {
  const clamped = Math.max(0, Math.min(100, percentOff));
  return Math.round(subtotalCents * (1 - clamped / 100));
}

export function formatCurrency(cents: number, currency = "USD"): string {
  return `${currency} ${(cents / 100).toFixed(2)}`;
}
