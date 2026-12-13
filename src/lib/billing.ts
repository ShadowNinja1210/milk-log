import { formatShort } from './dates';
import type { Invoice, Payment, Price } from './types';

// `|| 0` turns -0 into 0, so a settled account never prints as "₹-0".
const round2 = (n: number) => Math.round(n * 100) / 100 || 0;

export function money(n: number): string {
  return `₹${round2(n).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

/** Billed minus paid. Positive = customer owes; negative = advance. */
export function balanceOf(invoices: Pick<Invoice, 'subtotal'>[], payments: Pick<Payment, 'amount'>[]): number {
  return round2(invoices.reduce((s, i) => s + Number(i.subtotal), 0) - payments.reduce((s, p) => s + Number(p.amount), 0));
}

/** Same rule as the database `price_for`: the customer's own price wins, else the common price. */
export function priceOn(prices: Price[], customerId: string | null, productId: string, date: string): number | null {
  const latest = (cid: string | null) => prices
    .filter((p) => p.product_id === productId && p.customer_id === cid && p.effective_from <= date)
    .sort((a, b) => b.effective_from.localeCompare(a.effective_from))[0];
  const own = customerId ? latest(customerId)?.price : null;
  const value = own ?? latest(null)?.price;
  return value === null || value === undefined ? null : Number(value);
}

type Labels = { bill: string; billTotal: string; totalDue: string; advance: string };

/** Plain text the milkman pastes into WhatsApp. `balance` is what is owed today. */
export function billMessage(
  invoice: Invoice, customer: { name: string; flat_no: string }, balance: number,
  lang: 'en' | 'hi', labels: Labels, appName: string, unitName: (unit: string) => string = (u) => u,
): string {
  return [
    `🥛 ${appName}`,
    `${customer.name} (${customer.flat_no})`,
    `${labels.bill}: ${formatShort(invoice.period_start, lang)} – ${formatShort(invoice.period_end, lang)}`,
    '',
    ...invoice.lines.map((l) => `${l.name}: ${Number(l.quantity)} ${unitName(l.unit)} = ${money(Number(l.amount))}`),
    `${labels.billTotal}: ${money(Number(invoice.subtotal))}`,
    balance < 0 ? `${labels.advance}: ${money(-balance)}` : `${labels.totalDue}: ${money(balance)}`,
  ].join('\n');
}
