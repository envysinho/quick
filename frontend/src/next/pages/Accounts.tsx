import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import type { AccountChargeResponse, AccountDetailResponse, AccountStatus, AccountSummaryResponse, ClientResponse, PaymentMethod, ProductResponse } from "@/types/api";
import type { PendingAction } from "@/next/components/nav-items";
import { isManagerRole, isOwnerRole } from "@/lib/roles";
import {
  AlertTriangle,
  Ban,
  Banknote,
  BellRinging,
  CheckCircle2,
  FileText,
  CalendarDays,
  ChevronRight,
  Loader2,
  MessageCircle,
  Package,
  Plus,
  Smartphone,
  WalletCards,
  XIcon,
  type AppIcon,
} from "@/next/components/icons";
import { todayInLima } from "@/next/components/DayNavigator";
import FilterTabs from "@/next/components/FilterTabs";
import {
  FormDate,
  fieldInputClass,
  FormRow,
  FormSection,
  FormSelect,
  groupRowClass,
  SheetIntro,
  SheetSubmit,
} from "@/next/components/ios-form";
import { TINTS, VoidReasonPanel } from "@/next/components/movements";
import { showToast } from "@/next/components/Toast";
import { Button } from "@/next/components/ui/button";
import { Sheet, SheetContent } from "@/next/components/ui/sheet";
import { Skeleton } from "@/next/components/ui/skeleton";
import { useAuth } from "@/contexts/AuthContext";
import {
  cancelAccount,
  chargeAccount,
  getAccount,
  getAccountStatementPdf,
  getPaymentReceiptPdf,
  listAccounts,
  listClients,
  listProducts,
  markAccountReminded,
  openAccount,
  payAccount,
  updateAccountDueDate,
  voidAccountCharge,
} from "@/lib/api";
import { sharePdf } from "@/lib/pdf";
import {
  accountTint,
  buildAccountReminderUrl,
  buildPaymentPayload,
  dueLabel,
  dueTone,
  formatLongDate,
  type PaymentForm,
} from "@/lib/accounts";
import { ACCOUNT_STATUS_LABELS, formatCurrency, formatDate, formatPaymentMethod, fullName } from "@/lib/constants";
import { cn } from "@/lib/utils";

type AccountFilter = "open" | "overdue" | "history";

const FILTERS: { value: AccountFilter; label: string }[] = [
  { value: "open", label: "Abiertas" },
  { value: "overdue", label: "Vencidas" },
  { value: "history", label: "Historial" },
];

function initials(name: string | null | undefined) {
  return String(name ?? "")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

/** Opens WhatsApp with the reminder and records that it was sent (for "Cobrar hoy"). */
export function ReminderLink({
  account,
  onReminded,
  className,
  children,
  label,
}: {
  account: AccountSummaryResponse;
  onReminded?: () => void;
  className?: string;
  children?: ReactNode;
  label?: string;
}) {
  const { logout } = useAuth();
  const url = buildAccountReminderUrl(account);
  if (!url) return null;
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      aria-label={label ?? `Enviar recordatorio por WhatsApp a ${account.clientName}`}
      title="Recordatorio por WhatsApp"
      className={className}
      onClick={() => {
        markAccountReminded(account.id, logout)
          .then(() => onReminded?.())
          .catch(() => {});
      }}
    >
      {children}
    </a>
  );
}

function AccountRow({
  account,
  onOpen,
  onReminded,
}: {
  account: AccountSummaryResponse;
  onOpen: (account: AccountSummaryResponse) => void;
  onReminded?: () => void;
}) {
  const isOpen = account.status === "OPEN";
  const tone = isOpen ? dueTone(account) : "blue";
  const reminderUrl = isOpen ? buildAccountReminderUrl(account) : null;

  return (
    <li className="group/row flex items-center gap-3 sm:gap-4">
      <span
        className={cn(
          "flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold",
          TINTS[tone].soft
        )}
        aria-hidden="true"
      >
        {initials(account.clientName)}
      </span>
      <div className="flex min-w-0 flex-1 items-center gap-3 border-b border-border/70 py-3 group-last/row:border-0">
        <button
          type="button"
          onClick={() => onOpen(account)}
          className="flex min-w-0 flex-1 items-center gap-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium">{account.clientName}</span>
            <span className="block truncate text-sm text-muted-foreground">
              {isOpen ? (
                <>
                  <span className={cn("font-medium", TINTS[tone].text)}>{dueLabel(account)}</span>
                  {account.remindedToday && " · Recordado hoy"}
                </>
              ) : (
                account.status ? ACCOUNT_STATUS_LABELS[account.status] : ""
              )}
            </span>
          </span>
          <strong className="shrink-0 text-sm font-semibold tabular-nums sm:text-base">
            {formatCurrency(isOpen ? account.balance : account.chargedTotal)}
          </strong>
          <ChevronRight className="size-4 shrink-0 text-muted-foreground/60" weight="bold" />
        </button>
        {reminderUrl && (
          <ReminderLink
            account={account}
            onReminded={onReminded}
            className={cn(
              "flex size-9 shrink-0 items-center justify-center rounded-full transition-transform outline-none active:scale-90 focus-visible:ring-2 focus-visible:ring-ring",
              TINTS.green.soft
            )}
          >
            <MessageCircle className="size-5" weight="fill" />
          </ReminderLink>
        )}
      </div>
    </li>
  );
}

/** Amount field: "S/" on the left of the typed value, like the payment rows elsewhere in the app. */
function MoneyInput({ id, value, onChange }: { id?: string; value: string; onChange: (value: string) => void }) {
  return (
    <>
      <span className="text-base text-muted-foreground">S/</span>
      <input
        id={id}
        inputMode="decimal"
        placeholder="0.00"
        className={cn(fieldInputClass, "tabular-nums")}
        value={value}
        onChange={(event) => onChange(event.target.value.replace(",", ".").replace(/[^\d.]/g, ""))}
      />
    </>
  );
}

function DetailRow({ label, children }: { label: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-3 px-4 py-2">
      <span className="shrink-0 text-base">{label}</span>
      <span className="min-w-0 text-right text-base break-words text-muted-foreground">{children}</span>
    </div>
  );
}

const EMPTY_PAYMENT: PaymentForm = { amount: "", paymentMethod: "EFECTIVO", yapeAmount: "", cashAmount: "" };

/** One account: balance, charges, payments and the actions (charge, pay, change date, cancel). */
type AccountDetailSheetProps = {
  accountId: number | null;
  products: ProductResponse[];
  canManage?: boolean;
  onClose: () => void;
  onChanged: () => void;
};

export function AccountDetailSheet({ accountId, products, canManage, onClose, onChanged }: AccountDetailSheetProps) {
  const { logout, user } = useAuth();
  // Cancelling an account forgives its debt: owner (and sudo) only, not the supervisor.
  const canCancel = isOwnerRole(user?.role);
  const [detail, setDetail] = useState<AccountDetailResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [panel, setPanel] = useState<"charge" | "pay" | "date" | "cancel" | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [chargeForm, setChargeForm] = useState({ productId: "", quantity: "1" });
  const [paymentForm, setPaymentForm] = useState(EMPTY_PAYMENT);
  const [dueDate, setDueDate] = useState("");
  const [voidingCharge, setVoidingCharge] = useState<AccountChargeResponse | null>(null);
  const [pdfBusy, setPdfBusy] = useState<string | number | null>(null); // "statement" | payment id

  const load = useCallback(async () => {
    if (!accountId) return;
    try {
      setDetail(await getAccount(accountId, logout));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al cargar la cuenta");
    }
  }, [accountId, logout]);

  useEffect(() => {
    setDetail(null);
    setError(null);
    setPanel(null);
    setVoidingCharge(null);
    setChargeForm({ productId: "", quantity: "1" });
    setPaymentForm(EMPTY_PAYMENT);
    load();
  }, [load]);

  const account = detail?.account;
  const isOpen = account?.status === "OPEN";
  const blocked = Boolean(account?.overdue);
  const reminderUrl = account && isOpen ? buildAccountReminderUrl(account) : null;
  const chargeProduct = products.find((product) => product.id === Number(chargeForm.productId));
  const chargeTotal = chargeProduct ? Number(chargeProduct.price) * (Number(chargeForm.quantity) || 0) : 0;

  const run = async (action: () => Promise<unknown>, successMessage: string, afterSuccess?: () => void) => {
    setError(null);
    setIsSaving(true);
    try {
      await action();
      showToast(successMessage);
      afterSuccess?.();
      setPanel(null);
      await load();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo completar la acción");
    } finally {
      setIsSaving(false);
    }
  };

  const submitCharge = (event: FormEvent) => {
    event.preventDefault();
    if (accountId == null) return;
    const quantity = Number(chargeForm.quantity);
    if (!chargeForm.productId) return setError("Elige un producto");
    if (!Number.isInteger(quantity) || quantity < 1) return setError("La cantidad debe ser al menos 1");
    run(
      () => chargeAccount(accountId, { productId: Number(chargeForm.productId), quantity }, logout),
      "Producto cargado a la cuenta",
      () => setChargeForm({ productId: "", quantity: "1" })
    );
  };

  const submitPayment = (event: FormEvent) => {
    event.preventDefault();
    if (accountId == null) return;
    let payload: ReturnType<typeof buildPaymentPayload>;
    try {
      payload = buildPaymentPayload(paymentForm);
    } catch (err) {
      return setError(err instanceof Error ? err.message : "Pago no válido");
    }
    run(() => payAccount(accountId, payload, logout), "Pago registrado", () => setPaymentForm(EMPTY_PAYMENT));
  };

  const submitDueDate = (event: FormEvent) => {
    event.preventDefault();
    if (accountId == null) return;
    if (!dueDate) return setError("Elige la fecha de pago");
    run(() => updateAccountDueDate(accountId, dueDate, logout), "Fecha de pago actualizada");
  };

  const givePdf = async (key: string | number, getBlob: () => Promise<Blob>, fileName: string, title: string) => {
    setError(null);
    setPdfBusy(key);
    try {
      const blob = await getBlob();
      const result = await sharePdf(blob, fileName, title);
      if (result === "downloaded") showToast("PDF descargado");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo generar el PDF");
    } finally {
      setPdfBusy(null);
    }
  };

  const handleCancel = () => {
    if (accountId == null) return;
    run(() => cancelAccount(accountId, logout), "Cuenta cancelada");
  };

  return (
    <Sheet open={Boolean(accountId)} onOpenChange={(open) => !open && onClose()}>
      <SheetContent presentation="card">
        {!account ? (
          <div className="space-y-3 p-6">
            <Skeleton className="h-16 w-full rounded-2xl" />
            <Skeleton className="h-40 w-full rounded-2xl" />
            {error && (
              <p className="text-sm text-destructive" role="alert">
                {error}
              </p>
            )}
          </div>
        ) : (
          <>
            <SheetIntro
              icon={WalletCards}
              tintClass={TINTS[accountTint(account)].soft}
              title={account.clientName}
              description={isOpen ? dueLabel(account) : account.status ? ACCOUNT_STATUS_LABELS[account.status] : ""}
            >
              <p className="text-3xl font-bold tracking-tight tabular-nums">{formatCurrency(account.balance)}</p>
              <p className="text-sm text-muted-foreground">Saldo pendiente</p>
            </SheetIntro>

            <div className="grid gap-5 px-4 pb-6">
              {isOpen && (
                <div className="grid grid-cols-2 gap-2.5">
                  <Button
                    type="button"
                    className="h-12 rounded-2xl text-base"
                    disabled={blocked || isSaving}
                    onClick={() => {
                      setError(null);
                      setPanel(panel === "charge" ? null : "charge");
                    }}
                  >
                    <Package className="size-5" weight="fill" />
                    Cargar
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    className="h-12 rounded-2xl text-base"
                    disabled={isSaving}
                    onClick={() => {
                      setError(null);
                      setPanel(panel === "pay" ? null : "pay");
                    }}
                  >
                    <Banknote className="size-5" weight="fill" />
                    Registrar pago
                  </Button>
                </div>
              )}

              {blocked && (
                <p
                  className="flex items-start gap-3 rounded-2xl bg-ios-red/12 px-4 py-3 text-sm font-medium text-ios-red"
                  role="status"
                >
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" weight="fill" />
                  La cuenta está vencida con saldo pendiente. No se pueden cargar más compras hasta que pague el saldo.
                </p>
              )}

              {panel === "charge" && (
                <form onSubmit={submitCharge} className="grid gap-4">
                  <FormSection title="Cargar producto">
                    <FormRow label="Producto" htmlFor="charge-product">
                      <FormSelect
                        id="charge-product"
                        value={chargeForm.productId}
                        onChange={(event) => setChargeForm((form) => ({ ...form, productId: event.target.value }))}
                        placeholder="Elegir producto"
                      >
                        {products.map((product) => (
                          <option key={product.id} value={product.id} disabled={product.stock < 1}>
                            {product.name} · {formatCurrency(product.price)} · stock {product.stock}
                          </option>
                        ))}
                      </FormSelect>
                    </FormRow>
                    <FormRow label="Cantidad" htmlFor="charge-quantity">
                      <input
                        id="charge-quantity"
                        inputMode="numeric"
                        className={cn(fieldInputClass, "tabular-nums")}
                        value={chargeForm.quantity}
                        onChange={(event) =>
                          setChargeForm((form) => ({ ...form, quantity: event.target.value.replace(/\D/g, "") }))
                        }
                      />
                    </FormRow>
                    <div className="flex min-h-12 items-center justify-between gap-3 px-4">
                      <span className="text-base font-semibold">Total</span>
                      <strong className="text-lg tabular-nums">{formatCurrency(chargeTotal)}</strong>
                    </div>
                  </FormSection>
                  <SheetSubmit error={error} disabled={isSaving}>
                    {isSaving ? <Loader2 className="size-5 animate-spin" /> : <Package className="size-5" />}
                    {isSaving ? "Cargando..." : "Cargar a la cuenta"}
                  </SheetSubmit>
                </form>
              )}

              {panel === "pay" && (
                <form onSubmit={submitPayment} className="grid gap-4">
                  <FormSection
                    title="Registrar pago"
                    footer={`El pago no puede superar el saldo (${formatCurrency(account.balance)}). Si lo cubre todo, la cuenta se cierra.`}
                  >
                    <FormRow label="Monto" htmlFor="pay-amount">
                      <MoneyInput
                          id="pay-amount"
                          value={paymentForm.amount}
                          onChange={(value) => setPaymentForm((form) => ({ ...form, amount: value }))}
                        />
                    </FormRow>
                    <FormRow label="Método" htmlFor="pay-method">
                      <FormSelect
                        id="pay-method"
                        value={paymentForm.paymentMethod}
                        onChange={(event) => setPaymentForm((form) => ({ ...form, paymentMethod: event.target.value as PaymentMethod }))}
                      >
                        <option value="EFECTIVO">Efectivo</option>
                        <option value="YAPE">Yape</option>
                        <option value="MIXTO">Mixto</option>
                      </FormSelect>
                    </FormRow>
                    {paymentForm.paymentMethod === "MIXTO" && (
                      <>
                        <FormRow label="Yape" htmlFor="pay-yape">
                          <MoneyInput
                          id="pay-yape"
                          value={paymentForm.yapeAmount}
                          onChange={(value) => setPaymentForm((form) => ({ ...form, yapeAmount: value }))}
                        />
                        </FormRow>
                        <FormRow label="Efectivo" htmlFor="pay-cash">
                          <MoneyInput
                          id="pay-cash"
                          value={paymentForm.cashAmount}
                          onChange={(value) => setPaymentForm((form) => ({ ...form, cashAmount: value }))}
                        />
                        </FormRow>
                      </>
                    )}
                  </FormSection>
                  <SheetSubmit error={error} disabled={isSaving}>
                    {isSaving ? <Loader2 className="size-5 animate-spin" /> : <Banknote className="size-5" />}
                    {isSaving ? "Registrando..." : "Registrar pago"}
                  </SheetSubmit>
                </form>
              )}

              {panel === "date" && (
                <form onSubmit={submitDueDate} className="grid gap-4">
                  <FormSection title="Fecha de pago">
                    <FormRow label="Vence" htmlFor="due-date">
                      <FormDate id="due-date" value={dueDate} min={todayInLima()} onChange={(e) => setDueDate(e.target.value)} />
                    </FormRow>
                  </FormSection>
                  <SheetSubmit error={error} disabled={isSaving}>
                    {isSaving ? <Loader2 className="size-5 animate-spin" /> : <CalendarDays className="size-5" />}
                    {isSaving ? "Guardando..." : "Guardar fecha"}
                  </SheetSubmit>
                </form>
              )}

              {panel === "cancel" && (
                <div className="grid gap-4">
                  <FormSection title="Cancelar cuenta">
                    <p className="px-4 py-3 text-base">
                      {Number(account.balance) > 0
                        ? `Quedan ${formatCurrency(account.balance)} sin cobrar. Al cancelar, ese saldo deja de contar como "Por cobrar".`
                        : "La cuenta se cierra sin saldo pendiente."}{" "}
                      El cliente y su historial se conservan.
                    </p>
                  </FormSection>
                  <div className="grid grid-cols-2 gap-2.5">
                    <Button
                      type="button"
                      variant="secondary"
                      className="h-12 rounded-2xl text-base"
                      disabled={isSaving}
                      onClick={() => setPanel(null)}
                    >
                      Volver
                    </Button>
                    <Button
                      type="button"
                      variant="destructive"
                      className="h-12 rounded-2xl text-base"
                      disabled={isSaving}
                      onClick={handleCancel}
                    >
                      {isSaving ? <Loader2 className="size-5 animate-spin" /> : <XIcon className="size-5" />}
                      {isSaving ? "Cancelando..." : "Cancelar cuenta"}
                    </Button>
                  </div>
                  {error && (
                    <p className="px-4 text-sm text-destructive" role="alert">
                      {error}
                    </p>
                  )}
                </div>
              )}

              {!panel && error && (
                <p className="px-4 text-sm text-destructive" role="alert">
                  {error}
                </p>
              )}

              <FormSection title="Resumen">
                <DetailRow label="Estado">{account.status ? ACCOUNT_STATUS_LABELS[account.status] : "—"}</DetailRow>
                <DetailRow label="Fecha de pago">
                  <span className={cn("tabular-nums", isOpen && TINTS[dueTone(account)].text)}>
                    {formatLongDate(account.dueDate)}
                  </span>
                </DetailRow>
                <DetailRow label="Abierta">{formatDate(account.openedAt)}</DetailRow>
                <DetailRow label="Cargado">{formatCurrency(account.chargedTotal)}</DetailRow>
                <DetailRow label="Pagado">{formatCurrency(account.paidTotal)}</DetailRow>
                <div className="flex min-h-12 items-center justify-between gap-3 px-4">
                  <span className="text-base font-semibold">Saldo</span>
                  <strong className="text-lg tabular-nums">{formatCurrency(account.balance)}</strong>
                </div>
              </FormSection>

              {voidingCharge && (
                <VoidReasonPanel
                  title={`Anular ${voidingCharge.quantity} × ${voidingCharge.productName}`}
                  explanation={`Se descuentan ${formatCurrency(voidingCharge.amount)} de la deuda y el producto vuelve al stock. Queda en el historial como anulado.`}
                  confirmLabel="Anular cargo"
                  onCancel={() => setVoidingCharge(null)}
                  onConfirm={async (reason) => {
                    await voidAccountCharge(account.id, voidingCharge.id, reason, logout);
                    showToast("Cargo anulado");
                    setVoidingCharge(null);
                    await load();
                    onChanged();
                  }}
                />
              )}

              {detail.charges.length > 0 && (
                <FormSection
                  title="Productos cargados"
                  footer={canManage && isOpen ? "Toca un cargo para anularlo si se registró por error." : undefined}
                >
                  {detail.charges.map((charge) => {
                    const canVoidCharge = canManage && isOpen && !charge.voided && !isSaving;
                    const content = (
                      <>
                        <WalletCards
                          className={cn("size-5 shrink-0", charge.voided ? "text-muted-foreground" : "text-ios-orange")}
                          weight="fill"
                        />
                        <div className="min-w-0 flex-1">
                          <p className={cn("truncate text-base", charge.voided && "text-muted-foreground line-through")}>
                            {charge.quantity} × {charge.productName}
                          </p>
                          <p className="truncate text-[13px] text-muted-foreground">
                            {charge.voided
                              ? `Anulado: ${charge.voidReason ?? "sin motivo"}${charge.voidedByName ? ` · ${charge.voidedByName}` : ""}`
                              : `${formatDate(charge.createdAt)}${charge.createdByName ? ` · ${charge.createdByName}` : ""}`}
                          </p>
                        </div>
                        <strong
                          className={cn(
                            "shrink-0 text-base tabular-nums",
                            charge.voided && "font-normal text-muted-foreground line-through"
                          )}
                        >
                          {formatCurrency(charge.amount)}
                        </strong>
                        {canVoidCharge && <Ban className="size-4 shrink-0 text-muted-foreground/70" />}
                      </>
                    );
                    return canVoidCharge ? (
                      <button
                        key={charge.id}
                        type="button"
                        className={cn(groupRowClass, "py-2.5")}
                        aria-label={`Anular cargo de ${charge.productName}`}
                        onClick={() => {
                          setError(null);
                          setPanel(null);
                          setVoidingCharge(charge);
                        }}
                      >
                        {content}
                      </button>
                    ) : (
                      <div key={charge.id} className="flex items-center gap-3 px-4 py-2.5">
                        {content}
                      </div>
                    );
                  })}
                </FormSection>
              )}

              {detail.payments.length > 0 && (
                <FormSection title="Pagos" footer="Toca un pago para descargar o compartir su recibo en PDF.">
                  {detail.payments.map((payment) => (
                    <button
                      key={payment.id}
                      type="button"
                      className={cn(groupRowClass, "py-2.5")}
                      disabled={pdfBusy !== null}
                      aria-label={`Recibo del pago de ${formatCurrency(payment.amount)}`}
                      onClick={() =>
                        givePdf(
                          payment.id,
                          () => getPaymentReceiptPdf(account.id, payment.id, logout),
                          `recibo-de-pago-${payment.id}.pdf`,
                          "Recibo de pago"
                        )
                      }
                    >
                      {payment.paymentMethod === "YAPE" ? (
                        <Smartphone className="size-5 shrink-0 text-ios-green" weight="fill" />
                      ) : (
                        <Banknote className="size-5 shrink-0 text-ios-green" weight="fill" />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-base">{formatPaymentMethod(payment)}</p>
                        <p className="truncate text-[13px] text-muted-foreground">
                          {formatDate(payment.createdAt)}
                          {payment.createdByName ? ` · ${payment.createdByName}` : ""}
                        </p>
                      </div>
                      <strong className="shrink-0 text-base tabular-nums">{formatCurrency(payment.amount)}</strong>
                      {pdfBusy === payment.id ? (
                        <Loader2 className="size-4 shrink-0 animate-spin text-muted-foreground" />
                      ) : (
                        <FileText className="size-4 shrink-0 text-muted-foreground/70" />
                      )}
                    </button>
                  ))}
                </FormSection>
              )}

              <FormSection>
                <button
                  type="button"
                  className={groupRowClass}
                  disabled={pdfBusy !== null}
                  onClick={() =>
                    givePdf(
                      "statement",
                      () => getAccountStatementPdf(account.id, logout),
                      `estado-de-cuenta-${account.id}.pdf`,
                      "Estado de cuenta"
                    )
                  }
                >
                  {pdfBusy === "statement" ? (
                    <Loader2 className="size-5 animate-spin text-muted-foreground" />
                  ) : (
                    <FileText className="size-5 text-muted-foreground" />
                  )}
                  <span className="flex-1">Estado de cuenta en PDF</span>
                  <ChevronRight className="size-4 text-muted-foreground/70" weight="bold" />
                </button>
                {reminderUrl && (
                  <ReminderLink account={account} onReminded={() => load().then(onChanged)} className={groupRowClass}>
                    <MessageCircle className="size-5 text-ios-green" weight="fill" />
                    <span className="flex-1">
                      Enviar recordatorio por WhatsApp
                      {account.remindedToday && (
                        <span className="block text-[13px] text-muted-foreground">Ya se envió hoy</span>
                      )}
                    </span>
                    <ChevronRight className="size-4 text-muted-foreground/70" weight="bold" />
                  </ReminderLink>
                )}
                {isOpen && canManage && (
                    <button
                      type="button"
                      className={groupRowClass}
                      onClick={() => {
                        setError(null);
                        setDueDate(account.dueDate ?? "");
                        setPanel(panel === "date" ? null : "date");
                      }}
                    >
                      <CalendarDays className="size-5 text-muted-foreground" />
                      <span className="flex-1">Cambiar fecha de pago</span>
                      <ChevronRight className="size-4 text-muted-foreground/70" weight="bold" />
                    </button>
                )}
              </FormSection>

              {isOpen && canCancel && (
                <div className="overflow-hidden rounded-2xl bg-card shadow-soft">
                  <button
                    type="button"
                    className={cn(groupRowClass, "text-ios-red")}
                    disabled={isSaving}
                    onClick={() => {
                      setError(null);
                      setPanel(panel === "cancel" ? null : "cancel");
                    }}
                  >
                    <XIcon className="size-5" />
                    <span className="flex-1">Cancelar cuenta</span>
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

type OpenAccountSheetProps = {
  open: boolean;
  clients: ClientResponse[];
  presetClientId?: number | string | null;
  onClose: () => void;
  onOpened: (account: AccountSummaryResponse) => void;
};

export function OpenAccountSheet({ open, clients, presetClientId = "", onClose, onOpened }: OpenAccountSheetProps) {
  const { logout } = useAuth();
  const [clientId, setClientId] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setClientId(presetClientId ? String(presetClientId) : "");
      setDueDate("");
      setError(null);
    }
  }, [open, presetClientId]);

  const available = clients.filter((client) => !client.openAccount);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!clientId) return setError("Elige un cliente");
    if (!dueDate) return setError("Elige la fecha de pago");
    setError(null);
    setIsSaving(true);
    try {
      const account = await openAccount({ clientId: Number(clientId), dueDate }, logout);
      showToast("Cuenta abierta");
      onOpened(account);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo abrir la cuenta");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
      <SheetContent presentation="card">
        <SheetIntro
          icon={WalletCards}
          tintClass={TINTS.orange.soft}
          title="Abrir cuenta"
          description="El cliente elige su fecha de pago. Cuando pague todo el saldo, la cuenta se cierra."
        />
        <form onSubmit={handleSubmit} className="grid gap-5 px-4 pb-6">
          <FormSection footer={available.length ? undefined : "Todos los clientes ya tienen una cuenta abierta."}>
            <FormRow label="Cliente" htmlFor="open-client">
              <FormSelect
                id="open-client"
                value={clientId}
                onChange={(event) => setClientId(event.target.value)}
                placeholder="Elegir cliente"
              >
                {available.map((client) => (
                  <option key={client.id} value={client.id}>
                    {fullName(client)}
                  </option>
                ))}
              </FormSelect>
            </FormRow>
            <FormRow label="Fecha de pago" htmlFor="open-due">
              <FormDate id="open-due" value={dueDate} min={todayInLima()} onChange={(e) => setDueDate(e.target.value)} />
            </FormRow>
          </FormSection>
          <SheetSubmit error={error} disabled={isSaving || !available.length}>
            {isSaving ? <Loader2 className="size-5 animate-spin" /> : <WalletCards className="size-5" />}
            {isSaving ? "Abriendo..." : "Abrir cuenta"}
          </SheetSubmit>
        </form>
      </SheetContent>
    </Sheet>
  );
}

/** Due today or already overdue, with something to pay: the people to remind today. */
export function isToCollectToday(account: AccountSummaryResponse) {
  return account.status === "OPEN" && Number(account.balance) > 0 && (account.overdue || account.daysUntilDue <= 0);
}

/**
 * "Cobrar hoy": everyone whose payment day is today or already passed, with a WhatsApp button each.
 * Sending is always a tap of the person (WhatsApp does not allow sending on its own); each tap is
 * remembered so the list shows who is still pending.
 */
function CollectTodaySheet({
  open,
  accounts,
  onClose,
  onOpenAccount,
  onReminded,
}: {
  open: boolean;
  accounts: AccountSummaryResponse[];
  onClose: () => void;
  onOpenAccount: (account: AccountSummaryResponse) => void;
  onReminded?: () => void;
}) {
  const pending = accounts.filter((account) => !account.remindedToday).length;
  return (
    <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
      <SheetContent presentation="card">
        <SheetIntro
          icon={BellRinging}
          tintClass={TINTS.red.soft}
          title="Cobrar hoy"
          description={
            pending > 0
              ? `Falta recordar a ${pending} de ${accounts.length}. Toca WhatsApp en cada uno.`
              : "Ya recordaste a todos hoy."
          }
        />
        <div className="grid gap-5 px-4 pb-6">
          <FormSection footer="Aquí aparecen las cuentas que vencen hoy o ya vencieron. El mensaje de WhatsApp incluye el saldo de cada cliente.">
            {accounts.map((account) => (
              <div key={account.id} className="flex min-h-14 items-center gap-3 px-4 py-2">
                <button
                  type="button"
                  className="min-w-0 flex-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  onClick={() => onOpenAccount(account)}
                >
                  <span className="block truncate text-base">{account.clientName}</span>
                  <span className="block truncate text-[13px]">
                    <span className={TINTS[dueTone(account)].text}>{dueLabel(account)}</span>
                    <span className="text-muted-foreground"> · debe {formatCurrency(account.balance)}</span>
                  </span>
                </button>
                {account.remindedToday && (
                  <CheckCircle2 className="size-5 shrink-0 text-ios-green" weight="fill" aria-label="Recordado hoy" />
                )}
                {buildAccountReminderUrl(account) ? (
                  <ReminderLink
                    account={account}
                    onReminded={onReminded}
                    className={cn(
                      "flex size-9 shrink-0 items-center justify-center rounded-full transition-transform outline-none active:scale-90 focus-visible:ring-2 focus-visible:ring-ring",
                      account.remindedToday ? "bg-foreground/6 text-muted-foreground" : TINTS.green.soft
                    )}
                  >
                    <MessageCircle className="size-5" weight="fill" />
                  </ReminderLink>
                ) : (
                  <span className="shrink-0 text-[13px] text-muted-foreground">Sin teléfono</span>
                )}
              </div>
            ))}
          </FormSection>
        </div>
      </SheetContent>
    </Sheet>
  );
}

/** Same card as the Inventario and Caja summaries: icon + label, big value, one line of help. */
function SummaryTile({
  icon: Icon,
  label,
  value,
  hint,
  isLoading,
  valueClass,
  className,
}: {
  icon: AppIcon;
  label: ReactNode;
  value: ReactNode;
  hint: ReactNode;
  isLoading?: boolean;
  valueClass?: string;
  className?: string;
}) {
  return (
    <div className={cn("min-w-0 rounded-2xl bg-card p-3.5 shadow-soft sm:rounded-3xl sm:p-5", className)}>
      <p className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground">
        <Icon className="size-4" />
        {label}
      </p>
      {isLoading ? (
        <Skeleton className="mt-2 h-7 w-24 rounded-lg" />
      ) : (
        <p className={cn("mt-1 truncate text-lg leading-tight font-bold tracking-tight tabular-nums sm:text-2xl", valueClass)}>
          {value}
        </p>
      )}
      <p className="mt-0.5 line-clamp-2 text-[13px] text-muted-foreground">{hint}</p>
    </div>
  );
}

/**
 * Cuentas: what each customer owes, when they pay, and the actions on it. Replaces the old
 * memberships section. `pendingAction === "newAccount"` (from the "+" menu) opens the form.
 */
type AccountsProps = {
  pendingAction?: PendingAction | null;
  onActionHandled?: () => void;
  initialAccountId?: number | null;
};

function Accounts({ pendingAction = null, onActionHandled, initialAccountId = null }: AccountsProps) {
  const { logout, user } = useAuth();
  const canManage = isManagerRole(user?.role);

  const [filter, setFilter] = useState<AccountFilter>("open");
  const [openAccounts, setOpenAccounts] = useState<AccountSummaryResponse[]>([]);
  const [history, setHistory] = useState<AccountSummaryResponse[]>([]);
  const [clients, setClients] = useState<ClientResponse[]>([]);
  const [products, setProducts] = useState<ProductResponse[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(initialAccountId);
  const [openingAccount, setOpeningAccount] = useState(false);
  const [showCollect, setShowCollect] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [open, closed, cancelled, clientList, productList] = await Promise.all([
        listAccounts({ status: "OPEN" }, logout),
        listAccounts({ status: "CLOSED" }, logout),
        listAccounts({ status: "CANCELLED" }, logout),
        listClients(logout),
        listProducts(logout),
      ]);
      setOpenAccounts(open);
      setHistory([...closed, ...cancelled].sort((a, b) => String(b.closedAt).localeCompare(String(a.closedAt))));
      setClients(clientList);
      setProducts(productList);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al cargar las cuentas");
    } finally {
      setIsLoading(false);
    }
  }, [logout]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (pendingAction === "newAccount") {
      setOpeningAccount(true);
      onActionHandled?.();
    }
  }, [pendingAction, onActionHandled]);

  const visible = useMemo(() => {
    if (filter === "history") return history;
    if (filter === "overdue") return openAccounts.filter((account) => account.overdue);
    return openAccounts;
  }, [filter, history, openAccounts]);

  const toCollect = useMemo(() => openAccounts.filter(isToCollectToday), [openAccounts]);
  const toCollectPending = toCollect.filter((account) => !account.remindedToday).length;

  const totals = useMemo(
    () => ({
      pending: openAccounts.reduce((sum, account) => sum + Number(account.balance), 0),
      open: openAccounts.length,
      overdue: openAccounts.filter((account) => account.overdue).length,
    }),
    [openAccounts]
  );

  return (
    <div className="flex flex-col gap-5 sm:gap-6">
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-4">
        <SummaryTile
          icon={WalletCards}
          label="Por cobrar"
          value={formatCurrency(totals.pending)}
          hint="Saldo de las cuentas abiertas. Aún no está en caja"
          isLoading={isLoading}
          className="max-sm:col-span-2"
        />
        <SummaryTile
          icon={CalendarDays}
          label="Cuentas abiertas"
          value={totals.open}
          hint="Una por cliente"
          isLoading={isLoading}
        />
        <SummaryTile
          icon={AlertTriangle}
          label="Vencidas"
          value={totals.overdue}
          hint="No pueden cargar más compras"
          isLoading={isLoading}
          valueClass={totals.overdue > 0 ? "text-ios-red" : undefined}
        />
      </div>

      {!isLoading && toCollect.length > 0 && (
        <button
          type="button"
          onClick={() => setShowCollect(true)}
          className="flex w-full items-center gap-3 rounded-2xl bg-ios-red/12 px-4 py-3 text-left text-ios-red outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <BellRinging className="size-5 shrink-0" weight="fill" />
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">
              Cobrar hoy · {toCollect.length} {toCollect.length === 1 ? "cliente" : "clientes"}
            </span>
            <span className="block text-sm">
              {toCollectPending > 0
                ? `Falta recordar a ${toCollectPending} por WhatsApp`
                : "Ya recordaste a todos hoy"}{" "}
              · {formatCurrency(toCollect.reduce((sum, account) => sum + Number(account.balance), 0))}
            </span>
          </span>
          <ChevronRight className="size-4 shrink-0" weight="bold" />
        </button>
      )}

      <section aria-label="Lista de cuentas" className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-1">
          <FilterTabs ariaLabel="Filtrar cuentas" options={FILTERS} value={filter} onChange={setFilter} />
          <div className="flex items-center gap-3">
            {!isLoading && (
              <span className="text-sm text-muted-foreground tabular-nums">
                {visible.length} {visible.length === 1 ? "cuenta" : "cuentas"}
              </span>
            )}
            <Button className="hidden h-9 rounded-full px-4 lg:inline-flex" onClick={() => setOpeningAccount(true)}>
              <Plus />
              Abrir cuenta
            </Button>
          </div>
        </div>

        <div className="rounded-3xl bg-card px-4 py-2 shadow-soft sm:px-5">
          {isLoading ? (
            <div className="space-y-3 py-2">
              {Array.from({ length: 5 }).map((_, index) => (
                <Skeleton key={index} className="h-12 w-full rounded-xl" />
              ))}
            </div>
          ) : error ? (
            <p className="py-4 text-sm text-destructive" role="alert">
              {error}
            </p>
          ) : visible.length ? (
            <ul>
              {visible.map((account) => (
                <AccountRow
                  key={account.id}
                  account={account}
                  onOpen={(item) => setSelectedId(item.id)}
                  onReminded={load}
                />
              ))}
            </ul>
          ) : (
            <p className="py-4 text-sm text-muted-foreground">
              {filter === "overdue"
                ? "No hay cuentas vencidas."
                : filter === "history"
                  ? "Aún no hay cuentas cerradas ni canceladas."
                  : "No hay cuentas abiertas."}
            </p>
          )}
        </div>
      </section>

      <AccountDetailSheet
        accountId={selectedId}
        products={products}
        canManage={canManage}
        onClose={() => setSelectedId(null)}
        onChanged={load}
      />

      <CollectTodaySheet
        open={showCollect}
        accounts={toCollect}
        onClose={() => setShowCollect(false)}
        onOpenAccount={(account) => {
          setShowCollect(false);
          setSelectedId(account.id);
        }}
        onReminded={load}
      />

      <OpenAccountSheet
        open={openingAccount}
        clients={clients}
        onClose={() => setOpeningAccount(false)}
        onOpened={(account) => {
          setOpeningAccount(false);
          load();
          setSelectedId(account.id);
        }}
      />
    </div>
  );
}

export default Accounts;
