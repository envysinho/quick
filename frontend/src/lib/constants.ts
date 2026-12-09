import type { AccountStatus, ExpenseCategory, MovementResponse, MovementType, PaymentMethod, StockMovementType } from "@/types/api";

export const MOVEMENT_TYPE_LABELS: Record<MovementType, string> = {
  PRODUCT_SALE: "Venta de producto",
  ACCOUNT_SALE: "Venta a cuenta",
  ACCOUNT_PAYMENT: "Pago de cuenta",
};

export const ACCOUNT_STATUS_LABELS: Record<AccountStatus, string> = {
  OPEN: "Abierta",
  CLOSED: "Pagada",
  CANCELLED: "Cancelada",
};

export const STOCK_MOVEMENT_TYPE_LABELS: Record<StockMovementType, string> = {
  PURCHASE: "Entrada",
  SALE: "Venta",
  ADJUSTMENT: "Ajuste",
};

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  STOCK_PURCHASE: "Compra de stock",
  SERVICES: "Servicios",
  RENT: "Alquiler",
  CLEANING: "Limpieza",
  MAINTENANCE: "Mantenimiento",
  WITHDRAWAL: "Retiro",
  OTHER: "Otro",
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  EFECTIVO: "Efectivo",
  YAPE: "Yape",
  MIXTO: "Mixto",
};

export function formatPaymentMethod(
  movement: Pick<MovementResponse, "paymentMethod" | "yapeAmount" | "cashAmount"> & Partial<Pick<MovementResponse, "type">>
): string {
  // A charge to an account is a sale, but nothing was received yet.
  if (movement.type === "ACCOUNT_SALE") return "A cuenta · sin cobrar";
  const method = movement.paymentMethod;
  if (!method) return "Sin método";

  const label = PAYMENT_METHOD_LABELS[method as PaymentMethod] ?? method;

  if (method === "MIXTO") {
    const parts: string[] = [];
    if (movement.yapeAmount != null) {
      parts.push(`Yape ${formatCurrency(movement.yapeAmount)}`);
    }
    if (movement.cashAmount != null) {
      parts.push(`Efectivo ${formatCurrency(movement.cashAmount)}`);
    }
    if (parts.length > 0) {
      return `${label} · ${parts.join(" · ")}`;
    }
  }

  return label;
}

export function formatCurrency(amount: number | string | null | undefined): string {
  return new Intl.NumberFormat("es-PE", {
    style: "currency",
    currency: "PEN",
  }).format(Number(amount ?? 0));
}

export function formatDate(dateString: string | null | undefined): string {
  if (!dateString) return "—";
  return new Intl.DateTimeFormat("es-PE", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(dateString));
}

export function fullName(entity: { firstName: string; lastName: string }): string {
  return `${entity.firstName} ${entity.lastName}`.trim();
}
