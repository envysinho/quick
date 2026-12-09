import { formatCurrency } from "@/lib/constants";
import type { AccountSummaryResponse, PaymentMethod } from "@/types/api";

/** The parts of an account the helpers below read (a full summary, or a client's open account). */
type AccountLike = Pick<AccountSummaryResponse, "dueDate" | "overdue" | "daysUntilDue">;

/** Traffic-light colour names, one per Tailwind tint used for due dates. */
export type DueTone = "gray" | "red" | "orange" | "green";

const shortDate = new Intl.DateTimeFormat("es-PE", { weekday: "short", day: "numeric", month: "short" });
const longDate = new Intl.DateTimeFormat("es-PE", { day: "numeric", month: "long" });

// Date-only values ("2026-12-10") are read as local dates: `new Date("2026-12-10")` is UTC
// midnight, which is the day before in Peru.
export function parseDateOnly(value: unknown): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value ?? ""));
  if (!match) return null;
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

const fullDate = new Intl.DateTimeFormat("es-PE", { day: "numeric", month: "long", year: "numeric" });

/** "10 de diciembre de 2026" for a date-only value, or "—". */
export function formatLongDate(value: unknown): string {
  const date = parseDateOnly(value);
  return date ? fullDate.format(date) : "—";
}

/** An open account follows the traffic light; a closed or cancelled one keeps the accounts' orange. */
export function accountTint(
  account: (AccountLike & { status?: AccountSummaryResponse["status"] }) | null | undefined
): DueTone {
  return account?.status === "OPEN" ? dueTone(account) : "orange";
}

function clean(text: string): string {
  return text.replace(/\./g, "").replace(",", "");
}

/** "Vence hoy", "Vence el jue 10 dic" or "Venció el jue 3 dic". */
export function dueLabel(account: AccountLike): string {
  const date = parseDateOnly(account.dueDate);
  if (!date) return "Sin fecha";
  if (account.overdue) return `Venció el ${clean(shortDate.format(date))}`;
  if (account.daysUntilDue === 0) return "Vence hoy";
  return `Vence el ${clean(shortDate.format(date))}`;
}

/**
 * Same traffic light as the memberships had in mclub: grey once the date has passed, red when 3 days
 * or less are left (today included), orange within the week, green when there is still time.
 */
export function dueTone(account: AccountLike): DueTone {
  if (account.overdue || account.daysUntilDue < 0) return "gray";
  if (account.daysUntilDue <= 3) return "red";
  if (account.daysUntilDue <= 7) return "orange";
  return "green";
}

function normalizeWhatsappPhone(phone: unknown): string | null {
  const digits = String(phone ?? "").replace(/\D/g, "");
  if (!digits) return null;
  if (digits.length === 9) return `51${digits}`;
  if (digits.startsWith("51")) return digits;
  return null;
}

/** wa.me link with the payment reminder, or null when the client has no usable phone. */
export function buildAccountReminderUrl(
  account: AccountLike & Pick<AccountSummaryResponse, "clientPhone" | "clientName" | "balance">
): string | null {
  const phone = normalizeWhatsappPhone(account.clientPhone);
  if (!phone || !(Number(account.balance) > 0)) return null;

  const date = parseDateOnly(account.dueDate);
  const balance = formatCurrency(account.balance);
  let when: string;
  if (account.overdue) {
    when = `Tu cuenta venció el ${date ? longDate.format(date) : "—"}. Paga lo antes posible.`;
  } else if (account.daysUntilDue === 0) {
    when = "Tu cuenta vence hoy, paga hoy.";
  } else {
    when = `Tu cuenta vence el ${date ? longDate.format(date) : "—"}.`;
  }

  const message = `Hola ${account.clientName}. ${when} Tu saldo es de ${balance}.`;
  return `https://wa.me/${phone}?${new URLSearchParams({ text: message }).toString()}`;
}

function moneyToCents(value: unknown): number {
  const amount = Number(value);
  return Number.isFinite(amount) ? Math.round(amount * 100) : Number.NaN;
}

/** Body for POST /api/accounts/{id}/payments from the form fields; throws a readable error. */
/** What the payment form holds: every amount is the text typed in its field. */
export interface PaymentForm {
  amount: string;
  paymentMethod: PaymentMethod;
  yapeAmount: string;
  cashAmount: string;
}

export function buildPaymentPayload(form: PaymentForm): {
  amount: number;
  paymentMethod: PaymentMethod;
  yapeAmount?: number;
  cashAmount?: number;
} {
  const amountCents = moneyToCents(form.amount);
  if (form.amount === "" || !Number.isFinite(amountCents) || amountCents <= 0) {
    throw new Error("Ingresa un monto mayor a cero");
  }
  const payload: { amount: number; paymentMethod: PaymentMethod; yapeAmount?: number; cashAmount?: number } = {
    amount: Number(form.amount),
    paymentMethod: form.paymentMethod,
  };
  if (form.paymentMethod === "MIXTO") {
    const yapeCents = moneyToCents(form.yapeAmount);
    const cashCents = moneyToCents(form.cashAmount);
    if (
      form.yapeAmount === "" ||
      form.cashAmount === "" ||
      !Number.isFinite(yapeCents) ||
      !Number.isFinite(cashCents) ||
      yapeCents < 0 ||
      cashCents < 0
    ) {
      throw new Error("Ingresa el monto en Yape y en efectivo");
    }
    if (yapeCents + cashCents !== amountCents) {
      throw new Error("La suma de Yape y efectivo debe ser igual al pago");
    }
    payload.yapeAmount = Number(form.yapeAmount);
    payload.cashAmount = Number(form.cashAmount);
  }
  return payload;
}
