export const FREE_KG = 15000;
export const DEMO_TON_PRICE = 400;

export function freightSubsidy(netKg: number): { tons: number; fee: number } {
  const tons = Math.max(0, FREE_KG - netKg) / 1000;
  return { tons, fee: Math.round(tons * DEMO_TON_PRICE) };
}

export function statementTotals(subtotal: number): {
  subtotal: number;
  tax: number;
  total: number;
} {
  const tax = Math.round(subtotal * 0.05);
  return { subtotal, tax, total: subtotal + tax };
}
