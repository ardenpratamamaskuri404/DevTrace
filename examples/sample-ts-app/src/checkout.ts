import {
  applyDiscount,
  calculateSubtotal,
  formatCurrency,
  type LineItem
} from "./pricing.js";

export interface CheckoutSummary {
  readonly subtotalCents: number;
  readonly totalCents: number;
  readonly formattedTotal: string;
}

export function buildCheckoutSummary(
  items: readonly LineItem[],
  discountPercent = 0
): CheckoutSummary {
  const subtotalCents = calculateSubtotal(items);
  const totalCents = applyDiscount(subtotalCents, discountPercent);
  return {
    subtotalCents,
    totalCents,
    formattedTotal: formatCurrency(totalCents)
  };
}
