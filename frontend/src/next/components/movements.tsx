import { useState, type FormEvent, type ReactNode } from "react";
import type { MovementResponse, MovementType } from "@/types/api";
import { Ban, Banknote, ChevronRight, Loader2, Package, ShoppingCart, WalletCards, type AppIcon } from "@/next/components/icons";
import { FormSection, groupRowClass, SheetIntro } from "@/next/components/ios-form";
import { showToast } from "@/next/components/Toast";
import { Button } from "@/next/components/ui/button";
import { Sheet, SheetContent } from "@/next/components/ui/sheet";
import { useAuth } from "@/contexts/AuthContext";
import { voidMovement } from "@/lib/api";
import {
  formatCurrency,
  formatPaymentMethod,
  MOVEMENT_TYPE_LABELS,
} from "@/lib/constants";
import { cn } from "@/lib/utils";

// iOS system color classes, written literally so Tailwind generates them.
export type TintName = "blue" | "green" | "orange" | "purple" | "indigo" | "red" | "teal" | "pink" | "gray";

export const TINTS: Record<TintName, { text: string; soft: string; stroke: string }> = {
  blue: { text: "text-ios-blue", soft: "bg-ios-blue/12 text-ios-blue", stroke: "stroke-ios-blue" },
  green: { text: "text-ios-green", soft: "bg-ios-green/14 text-ios-green", stroke: "stroke-ios-green" },
  orange: { text: "text-ios-orange", soft: "bg-ios-orange/14 text-ios-orange", stroke: "stroke-ios-orange" },
  // "purple" is the app accent: it follows the color chosen in Perfil.
  purple: { text: "text-primary", soft: "bg-primary/12 text-primary", stroke: "stroke-primary" },
  indigo: { text: "text-ios-indigo", soft: "bg-ios-indigo/12 text-ios-indigo", stroke: "stroke-ios-indigo" },
  red: { text: "text-ios-red", soft: "bg-ios-red/12 text-ios-red", stroke: "stroke-ios-red" },
  teal: { text: "text-ios-teal", soft: "bg-ios-teal/14 text-ios-teal", stroke: "stroke-ios-teal" },
  pink: { text: "text-ios-pink", soft: "bg-ios-pink/12 text-ios-pink", stroke: "stroke-ios-pink" },
  // Already over: grey, so it is never mistaken for "about to expire" (orange/red).
  gray: { text: "text-muted-foreground", soft: "bg-foreground/6 text-muted-foreground", stroke: "stroke-muted-foreground" },
};

// One meaning per color across the app (purple is the app accent): clients blue,
// accounts orange, money received green, products pink.
export const MOVEMENT_STYLES: Partial<Record<MovementType, { icon: AppIcon; tint: TintName }>> = {
  PRODUCT_SALE: { icon: Package, tint: "pink" },
  ACCOUNT_SALE: { icon: WalletCards, tint: "orange" },
  ACCOUNT_PAYMENT: { icon: Banknote, tint: "green" },
};

/** Account movements change an account's balance, so they are managed from the account itself. */
export function isAccountMovement(movement: MovementResponse) {
  return movement.type === "ACCOUNT_SALE" || movement.type === "ACCOUNT_PAYMENT";
}

const movementTimeFormatter = new Intl.DateTimeFormat("es-PE", { hour: "2-digit", minute: "2-digit", hour12: false });
const movementDayFormatter = new Intl.DateTimeFormat("es-PE", { day: "numeric", month: "short" });

const limaDayFormatter = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima" });

/** True when the movement was registered today (Lima): the business day is still open. */
export function isFromToday(movement: MovementResponse) {
  if (!movement.createdAt) return false;
  const date = new Date(movement.createdAt);
  if (Number.isNaN(date.getTime())) return false;
  return limaDayFormatter.format(date) === limaDayFormatter.format(new Date());
}

const detailDateFormatter = new Intl.DateTimeFormat("es-PE", {
  weekday: "long",
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

function DetailRow({ label, children }: { label: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-3 px-4 py-2">
      <span className="shrink-0 text-base">{label}</span>
      <span className="min-w-0 text-right text-base break-words text-muted-foreground">{children}</span>
    </div>
  );
}

/**
 * Annulment form: the reason is required (min. 3 characters). Used for sales in Movimientos and for
 * charges inside an account. `onConfirm(reason)` does the request; errors are shown here.
 */
type VoidReasonPanelProps = {
  title?: string;
  explanation?: ReactNode;
  confirmLabel?: string;
  onCancel: () => void;
  onConfirm: (reason: string) => Promise<void>;
};

export function VoidReasonPanel({ title = "Anular", explanation, confirmLabel = "Anular", onCancel, onConfirm }: VoidReasonPanelProps) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const trimmed = reason.trim();

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (trimmed.length < 3) {
      setError("Escribe el motivo (al menos 3 letras)");
      return;
    }
    setError(null);
    setIsSaving(true);
    try {
      await onConfirm(trimmed);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo anular");
      setIsSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="grid gap-4">
      <FormSection title={title} footer={explanation}>
        <label htmlFor="void-reason" className="sr-only">
          Motivo
        </label>
        <textarea
          id="void-reason"
          rows={3}
          maxLength={300}
          autoFocus
          placeholder="Motivo (obligatorio). Ej.: se registró dos veces"
          className="block min-h-24 w-full resize-none bg-transparent px-4 py-3 text-base outline-none placeholder:text-muted-foreground/60"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
      </FormSection>
      <div className="grid grid-cols-2 gap-2.5">
        <Button
          type="button"
          variant="secondary"
          className="h-12 rounded-2xl text-base"
          disabled={isSaving}
          onClick={onCancel}
        >
          Volver
        </Button>
        <Button
          type="submit"
          variant="destructive"
          className="h-12 rounded-2xl text-base"
          disabled={isSaving || trimmed.length < 3}
        >
          {isSaving ? <Loader2 className="size-5 animate-spin" /> : <Ban className="size-5" />}
          {isSaving ? "Anulando..." : confirmLabel}
        </Button>
      </div>
      {error && (
        <p className="px-4 text-sm text-destructive" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

/** Why a movement can't be annulled here (null when it can). */
function voidBlockReason(movement: MovementResponse) {
  if (movement.voided) return "Ya fue anulado.";
  if (movement.type === "ACCOUNT_PAYMENT") return "Los pagos de cuentas no se anulan: ya entraron a caja.";
  if (movement.type === "PRODUCT_SALE" && !isFromToday(movement)) {
    return "Solo se anulan ventas de hoy: los días anteriores ya están cerrados en caja.";
  }
  if (movement.type !== "PRODUCT_SALE" && movement.type !== "ACCOUNT_SALE") return "Este movimiento no se anula.";
  return null;
}

/**
 * One movement as a tappable row. Tapping opens its detail in a glass sheet, where a manager can
 * annul it with a reason: it is never deleted, it stays crossed out with who annulled it and why.
 * `compact` (Inicio) shows only the description, the client when there is one, and the time.
 */
type MovementRowProps = {
  movement: MovementResponse;
  canVoid?: boolean;
  canViewAudit?: boolean;
  onChanged?: () => void;
  compact?: boolean;
};

export function MovementRow({ movement, canVoid, canViewAudit, onChanged, compact = false }: MovementRowProps) {
  const { logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [voiding, setVoiding] = useState(false);
  const date = movement.createdAt ? new Date(movement.createdAt) : null;
  const isValidDate = date && !Number.isNaN(date.getTime());
  const typeLabel = movement.type ? MOVEMENT_TYPE_LABELS[movement.type] ?? movement.type : "";
  const style: { icon: AppIcon; tint: TintName } =
    (movement.type && MOVEMENT_STYLES[movement.type]) || { icon: ShoppingCart, tint: "blue" };
  const Icon = style.icon;
  const isVoided = Boolean(movement.voided);
  const when = isValidDate
    ? `${movementDayFormatter.format(date).replace(".", "")} · ${movementTimeFormatter.format(date)}`
    : null;
  const meta = compact
    ? [isVoided ? "Anulado" : null, movement.clientName, isValidDate ? movementTimeFormatter.format(date) : null].filter(Boolean)
    : [isVoided ? "Anulado" : null, movement.clientName ?? "Sin cliente", when, formatPaymentMethod(movement)].filter(Boolean);
  const blockReason = voidBlockReason(movement);

  return (
    <li className="group/row">
      <button
        type="button"
        onClick={() => {
          setVoiding(false);
          setOpen(true);
        }}
        className="flex w-full items-center gap-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring sm:gap-4"
      >
        <span
          className={cn(
            "flex size-10 shrink-0 items-center justify-center rounded-full",
            isVoided ? TINTS.gray.soft : TINTS[style.tint].soft
          )}
          aria-label={typeLabel}
        >
          <Icon className="size-5" weight="fill" />
        </span>
        <span className="flex min-w-0 flex-1 items-center gap-2.5 border-b border-border/70 py-2.5 group-last/row:border-0 sm:gap-3 sm:py-3">
          <span className="min-w-0 flex-1">
            <span className={cn("block truncate font-medium", isVoided && "text-muted-foreground line-through")}>
              {movement.description}
            </span>
            {meta.length > 0 && <span className="block truncate text-sm text-muted-foreground">{meta.join(" · ")}</span>}
          </span>
          <strong
            className={cn(
              "shrink-0 text-sm font-semibold tabular-nums sm:text-base",
              isVoided && "font-normal text-muted-foreground line-through"
            )}
          >
            {formatCurrency(movement.amount)}
          </strong>
          <ChevronRight className="size-4 shrink-0 text-muted-foreground/60" weight="bold" />
        </span>
      </button>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent presentation="card">
          <SheetIntro
            icon={Icon}
            tintClass={isVoided ? TINTS.gray.soft : TINTS[style.tint].soft}
            title={movement.description}
            description={
              isVoided
                ? `${typeLabel} · Anulado`
                : typeLabel
            }
          >
            <p className={cn("text-3xl font-bold tracking-tight tabular-nums", isVoided && "text-muted-foreground line-through")}>
              {formatCurrency(movement.amount)}
            </p>
          </SheetIntro>
          <div className="grid gap-5 px-4 pb-6">
            {voiding ? (
              <VoidReasonPanel
                title="Anular movimiento"
                explanation={
                  movement.type === "ACCOUNT_SALE"
                    ? "El producto vuelve al stock y se descuenta de la deuda del cliente. Queda en el historial como anulado."
                    : "El producto vuelve al stock y la venta deja de contar en caja y reportes. Queda en el historial como anulada."
                }
                onCancel={() => setVoiding(false)}
                onConfirm={async (reason) => {
                  if (movement.id == null) return;
                  await voidMovement(movement.id, reason, logout);
                  showToast("Movimiento anulado");
                  setOpen(false);
                  onChanged?.();
                }}
              />
            ) : (
              <>
                <FormSection
                  footer={
                    canVoid && !isVoided && blockReason
                      ? blockReason
                      : isVoided
                        ? "No cuenta en caja, ventas ni reportes."
                        : null
                  }
                >
                  <DetailRow label="Cliente">{movement.clientName ?? "Sin cliente"}</DetailRow>
                  <DetailRow label="Fecha">
                    <span className="first-letter:uppercase">{isValidDate ? detailDateFormatter.format(date) : "—"}</span>
                  </DetailRow>
                  <DetailRow label="Pago">{formatPaymentMethod(movement)}</DetailRow>
                  {Number(movement.quantity) > 0 && <DetailRow label="Cantidad">{movement.quantity}</DetailRow>}
                  {canViewAudit && <DetailRow label="Registrado por">{movement.createdByName ?? "—"}</DetailRow>}
                </FormSection>

                {isVoided && (
                  <FormSection title="Anulación">
                    <DetailRow label="Motivo">{movement.voidReason ?? "—"}</DetailRow>
                    {movement.voidedAt && (
                      <DetailRow label="Fecha">
                        <span className="first-letter:uppercase">{detailDateFormatter.format(new Date(movement.voidedAt))}</span>
                      </DetailRow>
                    )}
                    {canViewAudit && <DetailRow label="Anulado por">{movement.voidedByName ?? "—"}</DetailRow>}
                  </FormSection>
                )}

                {canVoid && !blockReason && (
                  <div className="overflow-hidden rounded-2xl bg-card shadow-soft">
                    <button
                      type="button"
                      className={cn(groupRowClass, "justify-center text-destructive")}
                      onClick={() => setVoiding(true)}
                    >
                      <Ban className="size-5" />
                      Anular movimiento
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </SheetContent>
      </Sheet>
    </li>
  );
}
