import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import type { CashRegisterResponse, DailyReportResponse, ExpenseResponse, MonthlyReportResponse, MovementResponse, RankingItem } from "@/types/api";
import { isManagerRole } from "@/lib/roles";
import {
  Banknote,
  Package,
  Trophy,
  Users,
  Receipt,
  Smartphone,
  TrendingDown,
  TrendingUp,
  UserPlus,
  WalletCards,
  type AppIcon,
} from "@/next/components/icons";
import DayNavigator, { todayInLima } from "@/next/components/DayNavigator";
import FilterTabs from "@/next/components/FilterTabs";
import MonthNavigator from "@/next/components/MonthNavigator";
import { Skeleton } from "@/next/components/ui/skeleton";
import { useAuth } from "@/contexts/AuthContext";
import { getDailyReport, getMonthlyReport } from "@/lib/api";
import { EXPENSE_CATEGORY_LABELS, formatCurrency, formatPaymentMethod } from "@/lib/constants";
import { formatMonthValue } from "@/lib/months";
import { cn } from "@/lib/utils";

type ReportType = "daily" | "monthly";
type ReportData = DailyReportResponse | MonthlyReportResponse;

const REPORT_TYPE_OPTIONS: { value: ReportType; label: string }[] = [
  { value: "daily", label: "Día" },
  { value: "monthly", label: "Mes" },
];

const PAGE_SIZE = 15;

const rowDateFormatter = new Intl.DateTimeFormat("es-PE", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

/* ---------- data helpers ---------- */

function getReportErrorMessage(err: unknown, fallback: string) {
  if (!(err instanceof Error)) return fallback;
  return err.message.toLowerCase() === "not found" ? fallback : err.message;
}

function toNumber(value: number | string | null | undefined) {
  return Number(value ?? 0);
}

function cashAmount(movement: MovementResponse) {
  if (movement.paymentMethod === "EFECTIVO") return toNumber(movement.amount);
  if (movement.paymentMethod === "MIXTO") return toNumber(movement.cashAmount);
  return 0;
}

function yapeAmount(movement: MovementResponse) {
  if (movement.paymentMethod === "YAPE") return toNumber(movement.amount);
  if (movement.paymentMethod === "MIXTO") return toNumber(movement.yapeAmount);
  return 0;
}

/* ---------- presentation helpers ---------- */

function formatRowDate(value: string | null) {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return null;
  return rowDateFormatter.format(date).replace(".", "");
}

function plural(count: number, one: string, many: string) {
  return `${count} ${count === 1 ? one : many}`;
}

function percentOf(part: number, total: number) {
  if (!total) return 0;
  return Math.round((part / total) * 100);
}

function SectionTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 px-1">
      <h2 className="text-lg font-semibold tracking-tight">{children}</h2>
      {aside}
    </div>
  );
}

function ShowMoreButton({ hidden, onClick }: { hidden: number; onClick: () => void }) {
  if (hidden <= 0) return null;
  return (
    <button
      type="button"
      onClick={onClick}
      className="h-12 w-full rounded-2xl bg-card text-base font-medium text-primary shadow-soft transition-transform outline-none active:scale-[0.99] focus-visible:ring-2 focus-visible:ring-ring"
    >
      Ver más ({hidden})
    </button>
  );
}

function CardSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3 py-2">
      {Array.from({ length: rows }).map((_, index) => (
        <Skeleton key={index} className="h-12 w-full rounded-xl" />
      ))}
    </div>
  );
}

/**
 * The headline: how much money stayed after expenses, told as a sentence,
 * with income (green) and expenses (red) as two bars to compare at a glance.
 */
function BalanceHero({
  label,
  income,
  expenses,
  net,
  isLoading,
}: {
  label: string;
  income: number;
  expenses: number;
  net: number;
  isLoading?: boolean;
}) {
  const max = Math.max(income, expenses, 1);
  const isNegative = net < 0;

  return (
    <section aria-label={label} className="min-w-0 rounded-3xl bg-card p-4 shadow-soft sm:p-6">
      <p className="text-sm font-medium text-muted-foreground">{label}</p>
      {isLoading ? (
        <Skeleton className="mt-2 h-10 w-40 rounded-xl" />
      ) : (
        <p
          className={cn(
            "mt-1 text-[2rem] leading-tight font-bold tracking-tight tabular-nums sm:text-5xl",
            isNegative ? "text-ios-red" : "text-foreground"
          )}
        >
          {formatCurrency(net)}
        </p>
      )}
      <p className="mt-1 text-[15px] text-muted-foreground">
        {isNegative
          ? "Se gastó más de lo que entró."
          : income === 0 && expenses === 0
            ? "Todavía no hay ventas ni gastos."
            : "Es lo que quedó después de los gastos."}
      </p>

      <div className="mt-5 grid gap-3">
        {[
          { name: "Entró", icon: TrendingUp, value: income, bar: "bg-ios-green", text: "text-ios-green" },
          { name: "Salió", icon: TrendingDown, value: expenses, bar: "bg-ios-red", text: "text-ios-red" },
        ].map(({ name, icon: Icon, value, bar, text }) => (
          <div key={name} className="grid gap-1.5">
            <div className="flex items-center justify-between gap-3 text-[15px]">
              <span className={cn("flex items-center gap-1.5 font-medium", text)}>
                <Icon className="size-4" weight="bold" />
                {name}
              </span>
              <span className="font-semibold tabular-nums">
                {isLoading ? "—" : `${name === "Salió" && value > 0 ? "−" : ""}${formatCurrency(value)}`}
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-foreground/6">
              <div
                className={cn("h-full rounded-full transition-[width] duration-500", bar)}
                style={{ width: isLoading ? "0%" : `${(value / max) * 100}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

/** A row with a tinted icon, a title with a plain-language subtitle, the amount and its share bar. */
function ShareRow({
  icon: Icon,
  tint,
  bar,
  title,
  subtitle,
  amount,
  share,
}: {
  icon: AppIcon;
  tint: string;
  bar: string;
  title: ReactNode;
  subtitle: ReactNode;
  amount: number;
  share: number;
}) {
  return (
    <li className="group/row flex items-center gap-3 sm:gap-4">
      <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-full", tint)}>
        <Icon className="size-5" weight="fill" />
      </span>
      <div className="min-w-0 flex-1 border-b border-border/70 py-3 group-last/row:border-0">
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="line-clamp-2 font-medium break-words">{title}</p>
            <p className="line-clamp-2 text-sm break-words text-muted-foreground">{subtitle}</p>
          </div>
          <div className="shrink-0 text-right">
            <p className="font-semibold tabular-nums">{formatCurrency(amount)}</p>
            <p className="text-[12px] text-muted-foreground tabular-nums">{share}%</p>
          </div>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-foreground/6">
          <div className={cn("h-full rounded-full", bar)} style={{ width: `${share}%` }} />
        </div>
      </div>
    </li>
  );
}

/**
 * The three money figures, side by side, with the formula of each one in plain words.
 * Vendido counts what left the shop; Cobrado is what actually came in (cash + Yape);
 * Por cobrar is what open accounts still owe and is never counted as received money.
 */
function MoneyOverview({ data, isLoading, scope }: { data: ReportData | null; isLoading?: boolean; scope: string }) {
  const rows = [
    {
      key: "sold",
      icon: Package,
      tint: "bg-ios-pink/12 text-ios-pink",
      title: "Vendido",
      subtitle: `Ventas al contado + lo cargado a cuentas ${scope}`,
      amount: toNumber(data?.soldTotal),
    },
    {
      key: "collected",
      icon: Banknote,
      tint: "bg-ios-green/14 text-ios-green",
      title: "Cobrado",
      subtitle: `Efectivo y Yape que sí entró ${scope}, incluidos pagos de cuentas`,
      amount: toNumber(data?.collectedTotal),
    },
    {
      key: "pending",
      icon: WalletCards,
      tint: "bg-ios-orange/14 text-ios-orange",
      title: "Por cobrar",
      subtitle: "Lo que las cuentas abiertas aún deben, a hoy. No es dinero en caja",
      amount: toNumber(data?.pendingBalance),
    },
  ];

  return (
    <section aria-label="Vendido, cobrado y por cobrar" className="min-w-0 space-y-2">
      <SectionTitle>Vendido, cobrado y por cobrar</SectionTitle>
      <div className="rounded-3xl bg-card px-4 py-2 shadow-soft sm:px-5">
        {isLoading ? (
          <CardSkeleton />
        ) : (
          <ul>
            {rows.map(({ key, icon: Icon, tint, title, subtitle, amount }) => (
              <li key={key} className="group/row flex items-center gap-3 sm:gap-4">
                <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-full", tint)}>
                  <Icon className="size-5" weight="fill" />
                </span>
                <div className="flex min-w-0 flex-1 items-center gap-3 border-b border-border/70 py-3 group-last/row:border-0">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{title}</p>
                    <p className="line-clamp-2 text-sm break-words text-muted-foreground">{subtitle}</p>
                  </div>
                  <strong className="shrink-0 text-base font-semibold tabular-nums">{formatCurrency(amount)}</strong>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
      <p className="px-4 text-[13px] text-muted-foreground">
        Un producto cargado a una cuenta cuenta como vendido hoy, pero solo como cobrado el día que el cliente paga. Si
        paga en otro mes, ese pago entra al cobrado de ese mes.
      </p>
    </section>
  );
}

function IncomeSources({ data, isLoading }: { data: ReportData | null; isLoading?: boolean }) {
  const total = toNumber(data?.collectedTotal);
  const sources = [
    {
      key: "cash-sales",
      icon: Package,
      tint: "bg-ios-pink/12 text-ios-pink",
      bar: "bg-ios-pink",
      title: "Ventas al contado",
      subtitle: `${plural(toNumber(data?.productUnits), "unidad vendida", "unidades vendidas")} en ${plural(
        toNumber(data?.productSales),
        "venta",
        "ventas"
      )} en total (contado y a cuenta); el monto es solo lo cobrado al contado`,
      amount: toNumber(data?.cashSalesRevenue),
    },
    {
      key: "account-payments",
      icon: WalletCards,
      tint: "bg-ios-orange/14 text-ios-orange",
      bar: "bg-ios-orange",
      title: "Pagos de cuentas",
      subtitle: "Lo que los clientes pagaron de sus cuentas",
      amount: toNumber(data?.accountPaymentsTotal),
    },
    {
      key: "new-clients",
      icon: UserPlus,
      tint: "bg-ios-blue/12 text-ios-blue",
      bar: "bg-ios-blue",
      title: "Nuevos clientes",
      subtitle: plural(toNumber(data?.newClients), "cliente se registró", "clientes se registraron"),
      amount: null,
    },
  ];

  return (
    <section aria-label="De dónde vino el dinero" className="min-w-0 space-y-2">
      <SectionTitle>¿De dónde vino el dinero?</SectionTitle>
      <div className="rounded-3xl bg-card px-4 py-2 shadow-soft sm:px-5">
        {isLoading ? (
          <CardSkeleton />
        ) : (
          <ul>
            {sources.map(({ key, amount, ...source }) =>
              amount === null ? (
                <li key={key} className="group/row flex items-center gap-3 sm:gap-4">
                  <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-full", source.tint)}>
                    <source.icon className="size-5" weight="fill" />
                  </span>
                  <div className="min-w-0 flex-1 border-b border-border/70 py-3 group-last/row:border-0">
                    <p className="font-medium">{source.title}</p>
                    <p className="text-sm text-muted-foreground">{source.subtitle}</p>
                  </div>
                </li>
              ) : (
                <ShareRow key={key} {...source} amount={amount} share={percentOf(amount, total)} />
              )
            )}
          </ul>
        )}
      </div>
    </section>
  );
}

/**
 * Real profit of what was sold in the month: sale price minus the product's unit cost at the time of
 * the sale (cash and account sales; annulled ones excluded). Sales of products without a cost can't
 * be measured, so they are shown apart instead of being counted as pure profit.
 */
function ProfitCard({ data, isLoading }: { data: MonthlyReportResponse | null; isLoading?: boolean }) {
  const sold = toNumber(data?.soldTotal);
  const cost = toNumber(data?.costTotal);
  const profit = toNumber(data?.grossProfit);
  const withoutCost = toNumber(data?.soldWithoutCost);
  const measured = sold - withoutCost;
  const margin = measured > 0 ? Math.round((profit / measured) * 100) : 0;

  return (
    <section aria-label="Ganancia real de lo vendido" className="min-w-0 space-y-2">
      <SectionTitle>Ganancia real de lo vendido</SectionTitle>
      <div className="rounded-3xl bg-card p-4 shadow-soft sm:p-5">
        {isLoading ? (
          <CardSkeleton rows={2} />
        ) : (
          <>
            <p
              className={cn(
                "text-[2rem] leading-tight font-bold tracking-tight tabular-nums",
                profit < 0 ? "text-ios-red" : "text-ios-green"
              )}
            >
              {formatCurrency(profit)}
            </p>
            <p className="mt-1 text-[15px] text-muted-foreground">
              {measured > 0
                ? `Ganas ${margin}% de lo que vendes (precio de venta menos costo del producto).`
                : "Agrega el costo por unidad en Productos para ver cuánto ganas."}
            </p>
            <dl className="mt-4 grid gap-1.5 border-t border-border/60 pt-3 text-[15px]">
              {([
                ["Vendido con costo conocido", measured],
                ["Costo de esos productos", -cost],
              ] as [string, number][]).map(([label, value]) => (
                <div key={label} className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="font-semibold tabular-nums">
                    {value < 0 ? `−${formatCurrency(-value)}` : formatCurrency(value)}
                  </dd>
                </div>
              ))}
            </dl>
            {withoutCost > 0 && (
              <p className="mt-3 rounded-2xl bg-ios-orange/14 px-4 py-3 text-sm text-ios-orange">
                {formatCurrency(withoutCost)} se vendió en productos sin costo registrado: no se cuenta en la ganancia.
              </p>
            )}
          </>
        )}
      </div>
    </section>
  );
}

/** A "top" list: position, name, how many, and the amount. */
function RankingCard({
  title,
  icon: Icon,
  tint,
  items,
  countLabel,
  emptyText,
  isLoading,
}: {
  title: string;
  icon: AppIcon;
  tint: string;
  items: RankingItem[];
  countLabel: (count: number) => string;
  emptyText: string;
  isLoading?: boolean;
}) {
  return (
    <section aria-label={title} className="min-w-0 space-y-2">
      <SectionTitle>{title}</SectionTitle>
      <div className="rounded-3xl bg-card px-4 py-2 shadow-soft sm:px-5">
        {isLoading ? (
          <CardSkeleton />
        ) : items.length ? (
          <ol>
            {items.map((item, index) => (
              <li key={`${item.id ?? item.name}-${index}`} className="group/row flex items-center gap-3 sm:gap-4">
                <span
                  className={cn(
                    "flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold tabular-nums",
                    index === 0 ? tint : "bg-foreground/6 text-muted-foreground"
                  )}
                >
                  {index === 0 ? <Icon className="size-5" weight="fill" /> : index + 1}
                </span>
                <div className="flex min-w-0 flex-1 items-center gap-3 border-b border-border/70 py-3 group-last/row:border-0">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{item.name}</p>
                    <p className="text-sm text-muted-foreground tabular-nums">{countLabel(Number(item.count))}</p>
                  </div>
                  <strong className="shrink-0 font-semibold tabular-nums">{formatCurrency(item.amount)}</strong>
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <p className="py-4 text-sm text-muted-foreground">{emptyText}</p>
        )}
      </div>
    </section>
  );
}

function PaymentSplit({ cash, yape, isLoading }: { cash: number; yape: number; isLoading?: boolean }) {
  const total = cash + yape;
  return (
    <section aria-label="Cómo pagaron" className="min-w-0 space-y-2">
      <SectionTitle>¿Cómo pagaron?</SectionTitle>
      <div className="rounded-3xl bg-card px-4 py-2 shadow-soft sm:px-5">
        {isLoading ? (
          <CardSkeleton rows={2} />
        ) : (
          <ul>
            <ShareRow
              icon={Banknote}
              tint="bg-ios-teal/14 text-ios-teal"
              bar="bg-ios-teal"
              title="Efectivo"
              subtitle="Billetes y monedas"
              amount={cash}
              share={percentOf(cash, total)}
            />
            <ShareRow
              icon={Smartphone}
              tint="bg-ios-purple/12 text-ios-purple"
              bar="bg-ios-purple"
              title="Yape"
              subtitle="Pagos por el celular"
              amount={yape}
              share={percentOf(yape, total)}
            />
          </ul>
        )}
      </div>
    </section>
  );
}

/** One line of the cash-register count, with the efectivo / Yape split underneath. */
function CashLine({
  label,
  cash,
  yape,
  strong,
  valueClass,
  sign = "",
}: {
  label: string;
  cash: number;
  yape: number;
  strong?: boolean;
  valueClass?: string;
  sign?: string;
}) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-3 px-4 py-2.5">
      <span className="min-w-0">
        <span className={cn("block text-base", strong && "font-semibold")}>{label}</span>
        <span className="block text-[13px] text-muted-foreground tabular-nums">
          Efectivo {formatCurrency(cash)} · Yape {formatCurrency(yape)}
        </span>
      </span>
      <span className={cn("shrink-0 text-base tabular-nums", strong ? "font-semibold" : "text-muted-foreground", valueClass)}>
        {sign}
        {formatCurrency(cash + yape)}
      </span>
    </div>
  );
}

function CashDay({ cashRegister, isLoading }: { cashRegister?: CashRegisterResponse | null; isLoading?: boolean }) {
  const register: Partial<CashRegisterResponse> = cashRegister ?? {};
  const difference = toNumber(register.cashDifference) + toNumber(register.yapeDifference);
  const result =
    difference === 0
      ? { label: "✓ Cuadra", className: "text-ios-green", text: "El dinero contado coincide con lo esperado." }
      : difference > 0
        ? { label: `Sobra ${formatCurrency(difference)}`, className: "text-ios-orange", text: "Se contó más dinero del esperado." }
        : {
            label: `Falta ${formatCurrency(Math.abs(difference))}`,
            className: "text-ios-red",
            text: "Se contó menos dinero del esperado.",
          };

  return (
    <section aria-label="Caja del día" className="space-y-2">
      <SectionTitle
        aside={
          !isLoading && (
            <span
              className={cn(
                "rounded-full px-2.5 py-1 text-[13px] font-medium",
                register.closed ? "bg-foreground/6 text-muted-foreground" : "bg-ios-teal/14 text-ios-teal"
              )}
            >
              {register.closed ? "Cerrada" : "Abierta"}
            </span>
          )
        }
      >
        Caja del día
      </SectionTitle>
      <div className="divide-y divide-border/60 overflow-hidden rounded-3xl bg-card shadow-soft">
        {isLoading ? (
          <div className="px-4">
            <CardSkeleton rows={4} />
          </div>
        ) : (
          <>
            <CashLine label="Empezó con" cash={toNumber(register.openingCashAmount)} yape={toNumber(register.openingYapeAmount)} />
            <CashLine
              label="Entró"
              cash={toNumber(register.cashIncome)}
              yape={toNumber(register.yapeIncome)}
              valueClass="text-ios-green"
              sign="+"
            />
            <CashLine
              label="Salió"
              cash={toNumber(register.cashExpenses)}
              yape={toNumber(register.yapeExpenses)}
              valueClass={toNumber(register.cashExpenses) + toNumber(register.yapeExpenses) > 0 ? "text-ios-red" : undefined}
              sign={toNumber(register.cashExpenses) + toNumber(register.yapeExpenses) > 0 ? "−" : ""}
            />
            <CashLine
              label="Debería haber"
              cash={toNumber(register.expectedClosingCashAmount)}
              yape={toNumber(register.expectedClosingYapeAmount)}
              strong
            />
            {register.closed ? (
              <>
                <CashLine
                  label="Se contó"
                  cash={toNumber(register.closingCashAmount)}
                  yape={toNumber(register.closingYapeAmount)}
                />
                <div className="flex min-h-12 items-center justify-between gap-3 px-4 py-2.5">
                  <span className="min-w-0">
                    <span className="block text-base font-semibold">Resultado</span>
                    <span className="block text-[13px] text-muted-foreground">{result.text}</span>
                  </span>
                  <span className={cn("shrink-0 text-base font-semibold tabular-nums", result.className)}>{result.label}</span>
                </div>
              </>
            ) : (
              <p className="px-4 py-3 text-[13px] text-muted-foreground">
                La caja aún no se cierra. Al cerrarla en Caja verás si el dinero cuadra.
              </p>
            )}
          </>
        )}
      </div>
    </section>
  );
}

function ExpenseList({
  title,
  expenses,
  isLoading,
  canViewAudit,
  emptyText,
}: {
  title: string;
  expenses: ExpenseResponse[];
  isLoading?: boolean;
  canViewAudit?: boolean;
  emptyText: string;
}) {
  const [visible, setVisible] = useState(PAGE_SIZE);

  useEffect(() => {
    setVisible(PAGE_SIZE);
  }, [expenses]);

  const total = expenses.reduce((sum, expense) => sum + toNumber(expense.amount), 0);

  return (
    <section aria-label={title} className="space-y-2">
      <SectionTitle
        aside={
          !isLoading &&
          expenses.length > 0 && (
            <span className="text-sm text-muted-foreground tabular-nums">−{formatCurrency(total)}</span>
          )
        }
      >
        {title}
      </SectionTitle>
      <div className="rounded-3xl bg-card px-4 py-2 shadow-soft sm:px-5">
        {isLoading ? (
          <CardSkeleton />
        ) : expenses.length ? (
          <ul>
            {expenses.slice(0, visible).map((expense) => {
              const meta = [
                (expense.category && EXPENSE_CATEGORY_LABELS[expense.category]) || expense.category,
                formatRowDate(expense.createdAt),
                formatPaymentMethod(expense),
                expense.paidFromCashRegister ? "salió de caja" : "fuera de caja",
                canViewAudit && expense.createdByName ? `por ${expense.createdByName}` : null,
              ].filter(Boolean);
              return (
                <li key={expense.id} className="group/row flex items-center gap-3 sm:gap-4">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-foreground/6 text-muted-foreground">
                    <Receipt className="size-5" weight="fill" />
                  </span>
                  <div className="flex min-w-0 flex-1 items-center gap-3 border-b border-border/70 py-3 group-last/row:border-0">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{expense.note ?? expense.productName ?? "Gasto"}</p>
                      <p className="truncate text-sm text-muted-foreground">{meta.join(" · ")}</p>
                    </div>
                    <strong className="shrink-0 text-base font-semibold text-ios-red tabular-nums">
                      −{formatCurrency(expense.amount)}
                    </strong>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="py-4 text-sm text-muted-foreground">{emptyText}</p>
        )}
      </div>
      <ShowMoreButton hidden={expenses.length - visible} onClick={() => setVisible((count) => count + PAGE_SIZE)} />
    </section>
  );
}

function Reports() {
  const { logout, user } = useAuth();
  const [reportType, setReportType] = useState<ReportType>("daily");
  const [month, setMonth] = useState(() => formatMonthValue(new Date()));
  const [day, setDay] = useState(todayInLima);
  const [report, setReport] = useState<MonthlyReportResponse | null>(null);
  const [dailyReport, setDailyReport] = useState<DailyReportResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isDailyLoading, setIsDailyLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dailyError, setDailyError] = useState<string | null>(null);

  const handleUnauthorized = useCallback(() => {
    logout();
  }, [logout]);

  const loadReport = useCallback(async () => {
    setError(null);
    setIsLoading(true);
    try {
      const response = await getMonthlyReport(month, handleUnauthorized);
      setReport(response);
    } catch (err) {
      setError(getReportErrorMessage(err, "No se pudo cargar el reporte mensual"));
    } finally {
      setIsLoading(false);
    }
  }, [handleUnauthorized, month]);

  useEffect(() => {
    if (reportType === "daily") return;
    loadReport();
  }, [loadReport, reportType]);

  const loadDailyReport = useCallback(async () => {
    setDailyError(null);
    setIsDailyLoading(true);
    try {
      const response = await getDailyReport(day, handleUnauthorized);
      setDailyReport(response);
    } catch (err) {
      setDailyError(getReportErrorMessage(err, "No se pudo cargar el reporte diario"));
    } finally {
      setIsDailyLoading(false);
    }
  }, [day, handleUnauthorized]);

  useEffect(() => {
    if (reportType !== "daily") return;
    loadDailyReport();
  }, [loadDailyReport, reportType]);

  const canViewAudit = isManagerRole(user?.role);
  const isDaily = reportType === "daily";
  const activeError = isDaily ? dailyError : error;

  // The monthly report has no efectivo / Yape totals: add them up from its movements.
  const monthlyPayments = useMemo(() => {
    const movements = (report?.movements ?? []).filter((movement) => !movement.voided);
    return {
      cash: movements.reduce((total, movement) => total + cashAmount(movement), 0),
      yape: movements.reduce((total, movement) => total + yapeAmount(movement), 0),
    };
  }, [report]);

  const dailyCash = toNumber(dailyReport?.cashRevenue ?? dailyReport?.cashRegister?.cashIncome);
  const dailyYape = toNumber(dailyReport?.yapeRevenue ?? dailyReport?.cashRegister?.yapeIncome);

  return (
    <div className="flex flex-col gap-5 sm:gap-6">
      <FilterTabs
        ariaLabel="Tipo de reporte"
        options={REPORT_TYPE_OPTIONS}
        value={reportType}
        onChange={setReportType}
        className="w-full sm:w-auto sm:self-center"
      />

      {isDaily ? <DayNavigator day={day} onChange={setDay} /> : <MonthNavigator month={month} onChange={setMonth} />}

      {activeError && (
        <p className="px-1 text-sm text-destructive" role="alert">
          {activeError}
        </p>
      )}

      {isDaily ? (
        <>
          <BalanceHero
            label="Ganancia del día (sobre lo cobrado)"
            income={toNumber(dailyReport?.collectedTotal)}
            expenses={toNumber(dailyReport?.totalExpenses)}
            net={toNumber(dailyReport?.netBalance ?? dailyReport?.totalRevenue)}
            isLoading={isDailyLoading}
          />
          <MoneyOverview data={dailyReport} isLoading={isDailyLoading} scope="hoy" />
          <div className="grid gap-5 sm:gap-6 lg:grid-cols-2">
            <IncomeSources data={dailyReport} isLoading={isDailyLoading} />
            <PaymentSplit cash={dailyCash} yape={dailyYape} isLoading={isDailyLoading} />
          </div>
          <CashDay cashRegister={dailyReport?.cashRegister} isLoading={isDailyLoading} />
          <ExpenseList
            title="¿En qué se gastó?"
            expenses={dailyReport?.cashRegister?.expenses ?? []}
            isLoading={isDailyLoading}
            canViewAudit={canViewAudit}
            emptyText="No hubo gastos este día."
          />
        </>
      ) : (
        <>
          <BalanceHero
            label="Ganancia del mes (sobre lo cobrado)"
            income={toNumber(report?.collectedTotal)}
            expenses={toNumber(report?.totalExpenses)}
            net={toNumber(report?.netBalance ?? report?.totalRevenue)}
            isLoading={isLoading}
          />
          <MoneyOverview data={report} isLoading={isLoading} scope="este mes" />
          <div className="grid gap-5 sm:gap-6 lg:grid-cols-2">
            <IncomeSources data={report} isLoading={isLoading} />
            <PaymentSplit cash={monthlyPayments.cash} yape={monthlyPayments.yape} isLoading={isLoading} />
          </div>
          <ProfitCard data={report} isLoading={isLoading} />
          <div className="grid gap-5 sm:gap-6 lg:grid-cols-2">
            <RankingCard
              title="Productos más vendidos"
              icon={Trophy}
              tint="bg-ios-pink/12 text-ios-pink"
              items={report?.topProducts ?? []}
              countLabel={(count) => plural(count, "unidad", "unidades")}
              emptyText="No hubo ventas este mes."
              isLoading={isLoading}
            />
            <RankingCard
              title="Clientes que más compran"
              icon={Users}
              tint="bg-ios-blue/12 text-ios-blue"
              items={report?.topClients ?? []}
              countLabel={(count) => plural(count, "compra", "compras")}
              emptyText="Ninguna venta de este mes tiene cliente registrado."
              isLoading={isLoading}
            />
          </div>
          <ExpenseList
            title="¿En qué se gastó?"
            expenses={report?.expenses ?? []}
            isLoading={isLoading}
            canViewAudit={canViewAudit}
            emptyText="No hubo gastos este mes."
          />
        </>
      )}
    </div>
  );
}

export default Reports;
