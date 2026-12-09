import { useCallback, useEffect, useRef, useState, type ClipboardEvent, type FormEvent, type KeyboardEvent, type ReactNode, type SyntheticEvent } from "react";
import type { AccountSummaryResponse, ClientResponse, DashboardResponse, PaymentMethod, ProductResponse } from "@/types/api";
import type { PageId, PendingAction } from "@/next/components/nav-items";
import { isManagerRole } from "@/lib/roles";
import {
  Activity,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Hourglass,
  MessageCircle,
  Banknote,
  Loader2,
  Package,
  ShoppingCart,
  Smartphone,
  TrendingUp,
  UserPlus,
  Users,
  WalletCards,
  type AppIcon,
} from "@/next/components/icons";
import {
  ChoiceCard,
  choiceGroupClass,
  getInitials,
  QuantityStepper,
  SearchField,
} from "@/next/components/sale/SaleFormParts";
import { fieldInputClass, FormRow, FormSection } from "@/next/components/ios-form";
import { Button } from "@/next/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/next/components/ui/sheet";
import { Skeleton } from "@/next/components/ui/skeleton";
import { useAuth } from "@/contexts/AuthContext";
import {
  chargeAccount,
  markAccountReminded,
  createClient,
  getDashboard,
  listClients,
  listProducts,
  sellProduct,
} from "@/lib/api";
import { formatCurrency, fullName } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { MovementRow, TINTS, type TintName } from "@/next/components/movements";
import { buildAccountReminderUrl, dueLabel, dueTone } from "@/lib/accounts";

type SaleClientForm = {
  firstName: string;
  lastName: string;
  phone: string;
  documentId: string;
  active: boolean;
};

/** "A cuenta" is not a payment method: nothing is received now, it is charged to the client's account. */
type SalePayment = PaymentMethod | "CUENTA";

type SaleForm = {
  clientMode: "existing" | "new";
  clientId: string;
  productId: string;
  quantity: string;
  paymentMethod: SalePayment;
  yapeAmount: string;
  cashAmount: string;
  client: SaleClientForm;
};

type SaleStep = "product" | "client" | "pay";

const EMPTY_SALE_CLIENT: SaleClientForm = {
  firstName: "",
  lastName: "",
  phone: "",
  documentId: "",
  active: true,
};

const EMPTY_SALE_FORM: SaleForm = {
  clientMode: "existing",
  clientId: "",
  productId: "",
  quantity: "1",
  paymentMethod: "EFECTIVO",
  yapeAmount: "",
  cashAmount: "",
  client: EMPTY_SALE_CLIENT,
};

const RECENT_MOVEMENTS_PAGE_SIZE = 6;
const SALE_CLIENT_LIST_LIMIT = 30;
const SALE_CLIENT_PREVIEW_LIMIT = 5;
// "Cobrar" step: what each payment method means, in plain words.
const SALE_PAYMENT_OPTIONS: { value: SalePayment; label: string; description: string; icon: AppIcon; tint: string; disabled?: boolean }[] = [
  { value: "EFECTIVO", label: "Efectivo", description: "Paga todo en efectivo", icon: Banknote, tint: "bg-ios-green/14 text-ios-green" },
  { value: "YAPE", label: "Yape", description: "Paga todo por Yape", icon: Smartphone, tint: "bg-ios-purple/12 text-ios-purple" },
  { value: "MIXTO", label: "Yape + efectivo", description: "Una parte por Yape y el resto en efectivo", icon: WalletCards, tint: "bg-ios-teal/14 text-ios-teal" },
];

// Steps of the sale wizard; one question per screen.
const SALE_STEPS: SaleStep[] = ["product", "client", "pay"];
const SALE_STEP_TITLES: Record<SaleStep, string> = {
  client: "¿Para quién es?",
  product: "Elige el producto",
  pay: "Cobrar",
};

// "A cuenta" is not a payment method: nothing is received now, it is charged to the client's account.
const ACCOUNT_PAYMENT = "CUENTA";

function toCents(value: number | string | null | undefined) {
  return Math.round(Number(value || 0) * 100);
}

function normalizeSearch(value: unknown) {
  return String(value ?? "")
    .toLocaleLowerCase("es")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}
const TEXT_ONLY_INPUT_PATTERN = /[^\p{L}\s]/gu;
const TEXT_ONLY_VALUE_PATTERN = /^[\p{L}\s]+$/u;
const NINE_DIGIT_PHONE_PATTERN = /^\d{9}$/;
const POSITIVE_INTEGER_PATTERN = /^[1-9]\d*$/;

function sanitizeTextInput(value: string) {
  return value.replace(TEXT_ONLY_INPUT_PATTERN, "");
}

function sanitizePhoneInput(value: string) {
  return value.replace(/\D/g, "").slice(0, 9);
}

function sanitizePositiveIntegerInput(value: string) {
  return value.replace(/\D/g, "").replace(/^0+/, "");
}

function preventInvalidQuantityKey(event: KeyboardEvent) {
  if (event.key.length === 1 && !/\d/.test(event.key)) {
    event.preventDefault();
  }
}

function preventInvalidQuantityBeforeInput(event: SyntheticEvent) {
  const data = (event.nativeEvent as InputEvent).data;
  if (data && /\D/.test(data)) {
    event.preventDefault();
  }
}

function preventInvalidQuantityPaste(event: ClipboardEvent) {
  const value = event.clipboardData.getData("text");
  if (!POSITIVE_INTEGER_PATTERN.test(value)) {
    event.preventDefault();
  }
}

const BUSINESS_TIME_ZONE = "America/Lima";
const longDateFormatter = new Intl.DateTimeFormat("es-PE", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: BUSINESS_TIME_ZONE,
});
const hourFormatter = new Intl.DateTimeFormat("es-PE", {
  hour: "numeric",
  hour12: false,
  timeZone: BUSINESS_TIME_ZONE,
});

function greetingFor(date: Date) {
  const hour = Number(hourFormatter.format(date));
  if (hour < 12) return "Buenos días";
  if (hour < 19) return "Buenas tardes";
  return "Buenas noches";
}

/** Card in the style of Apple Health: colored icon + title, big value, tappable. */
function HealthCard({
  tint,
  icon: Icon,
  label,
  value,
  detail,
  onClick,
  children,
  className,
}: {
  tint: TintName;
  icon: AppIcon;
  label: ReactNode;
  value: ReactNode;
  detail?: ReactNode;
  onClick?: () => void;
  children?: ReactNode;
  className?: string;
}) {
  const colors = TINTS[tint] ?? TINTS.blue;
  const Wrapper = onClick ? "button" : "div";
  return (
    <Wrapper
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={cn(
        "flex min-w-0 flex-col gap-3 rounded-3xl bg-card p-4 text-left text-card-foreground shadow-soft outline-none sm:p-5",
        onClick && "transition-transform active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-ring",
        className
      )}
    >
      <div className="flex items-center gap-1.5">
        <Icon className={cn("size-4.5 shrink-0", colors.text)} weight="fill" />
        <span className={cn("min-w-0 flex-1 truncate text-sm font-semibold", colors.text)}>{label}</span>
        {onClick && <ChevronRight className="size-4 shrink-0 text-muted-foreground/60" weight="bold" />}
      </div>
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-3xl font-bold tracking-tight tabular-nums">{value}</p>
          {detail && <p className="mt-0.5 truncate text-sm text-muted-foreground">{detail}</p>}
        </div>
        {children}
      </div>
    </Wrapper>
  );
}

const EXPIRING_WINDOW_DAYS = 7;
const EXPIRING_VISIBLE = 5;

const expiryDateFormatter = new Intl.DateTimeFormat("es-PE", { weekday: "short", day: "numeric", month: "short" });

function initials(name: string | null | undefined) {
  return String(name ?? "")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

/** One account that is due soon: who owes how much, when, and the WhatsApp reminder. */
function ExpiringRow({ account, onOpen }: { account: AccountSummaryResponse; onOpen: () => void }) {
  const { logout } = useAuth();
  const tone = dueTone(account);
  const reminderUrl = buildAccountReminderUrl(account);

  return (
    <li className="group/row flex items-center gap-3 sm:gap-4">
      <span
        className={cn("flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold", TINTS[tone].soft)}
        aria-hidden="true"
      >
        {initials(account.clientName)}
      </span>
      <div className="flex min-w-0 flex-1 items-center gap-3 border-b border-border/70 py-3 group-last/row:border-0">
        <button
          type="button"
          onClick={onOpen}
          className="min-w-0 flex-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <p className="truncate font-medium">{account.clientName}</p>
          <p className="truncate text-sm text-muted-foreground">
            <span className={cn("font-medium", TINTS[tone].text)}>{dueLabel(account)}</span>
            {` · debe ${formatCurrency(account.balance)}`}
          </p>
        </button>
        {reminderUrl && (
          <a
            href={reminderUrl}
            target="_blank"
            rel="noreferrer"
            aria-label={`Enviar recordatorio por WhatsApp a ${account.clientName}`}
            title="Recordatorio por WhatsApp"
            onClick={() => markAccountReminded(account.id, logout).catch(() => {})}
            className={cn(
              "flex size-9 shrink-0 items-center justify-center rounded-full transition-transform outline-none active:scale-90 focus-visible:ring-2 focus-visible:ring-ring",
              TINTS.green.soft
            )}
          >
            <MessageCircle className="size-5" weight="fill" />
          </a>
        )}
      </div>
    </li>
  );
}

function ProgressRing({
  value,
  size = 96,
  stroke = 10,
  tint = "blue",
  showLabel = true,
}: {
  value: number;
  size?: number;
  stroke?: number;
  tint?: TintName;
  showLabel?: boolean;
}) {
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - Math.min(100, Math.max(0, value)) / 100);

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={stroke} className="stroke-foreground/8" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className={cn("transition-[stroke-dashoffset] duration-700", (TINTS[tint] ?? TINTS.blue).stroke)}
        />
      </svg>
      {showLabel && (
        <span className="absolute inset-0 flex items-center justify-center text-sm font-semibold tabular-nums">
          {value}%
        </span>
      )}
    </div>
  );
}

type DashboardProps = {
  onNavigate?: (page: PageId) => void;
  pendingAction?: PendingAction | null;
  onActionHandled?: () => void;
};

function Dashboard({ onNavigate, pendingAction = null, onActionHandled }: DashboardProps) {
  const { logout, user } = useAuth();
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [clients, setClients] = useState<ClientResponse[]>([]);
  const [products, setProducts] = useState<ProductResponse[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showSaleSheet, setShowSaleSheet] = useState(false);
  const [saleForm, setSaleForm] = useState<SaleForm>(EMPTY_SALE_FORM);
  const [saleError, setSaleError] = useState<string | null>(null);
  const [isSaleOptionsLoading, setIsSaleOptionsLoading] = useState(false);
  const [saleOptionsLoaded, setSaleOptionsLoaded] = useState(false);
  const [isSaleSubmitting, setIsSaleSubmitting] = useState(false);
  const [isSaleFabVisible, setIsSaleFabVisible] = useState(true);
  const [saleClientSearch, setSaleClientSearch] = useState("");
  const [saleProductSearch, setSaleProductSearch] = useState("");
  const [saleStep, setSaleStep] = useState(0);
  const [saleStepDirection, setSaleStepDirection] = useState(1);

  const canVoidMovements = isManagerRole(user?.role);
  const canViewAudit = isManagerRole(user?.role);

  const hasUserScrolledDashboardRef = useRef(false);

  const handleUnauthorized = useCallback(() => {
    logout();
  }, [logout]);

  const loadDashboard = useCallback(async () => {
    setError(null);
    setIsLoading(true);
    try {
      const response = await getDashboard(handleUnauthorized);
      setData(response);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al cargar el dashboard");
    } finally {
      setIsLoading(false);
    }
  }, [handleUnauthorized]);

  const loadSaleOptions = useCallback(async () => {
    setIsSaleOptionsLoading(true);
    try {
      const [clientsData, productsData] = await Promise.all([
        listClients(handleUnauthorized),
        listProducts(handleUnauthorized),
      ]);
      setClients(clientsData);
      setProducts(productsData);
      setSaleOptionsLoaded(true);
    } catch (err) {
      setSaleError(err instanceof Error ? err.message : "Error al cargar opciones de venta");
    } finally {
      setIsSaleOptionsLoading(false);
    }
  }, [handleUnauthorized]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const recentMovements = data?.recentMovements ?? [];
  const firstName = (user?.name || user?.username || "").trim().split(/\s+/)[0] ?? "";
  const dueThisWeek = data?.dueThisWeek ?? [];
  const activeAccountRate = data?.totalClients
    ? Math.round(((data?.activeAccounts ?? 0) / data.totalClients) * 100)
    : 0;

  useEffect(() => {
    if (isLoading) {
      hasUserScrolledDashboardRef.current = false;
      setIsSaleFabVisible(true);
    }
  }, [isLoading]);

  useEffect(() => {
    const desktopQuery = window.matchMedia("(min-width: 768px)");
    let animationFrame: number | null = null;
    let lastScrollY = window.scrollY;

    const updateFabVisibility = () => {
      const currentScrollY = window.scrollY;
      const isScrollingUp = currentScrollY < lastScrollY - 4;
      const isScrollingDown = currentScrollY > lastScrollY + 4;
      lastScrollY = currentScrollY;

      if (!desktopQuery.matches || !hasUserScrolledDashboardRef.current) {
        setIsSaleFabVisible(true);
        return;
      }

      if (isScrollingUp) {
        setIsSaleFabVisible(true);
        return;
      }

      if (isScrollingDown) {
        setIsSaleFabVisible(false);
      }
    };

    const scheduleUpdate = (shouldMarkUserScroll = false) => {
      if (shouldMarkUserScroll && desktopQuery.matches) {
        hasUserScrolledDashboardRef.current = true;
      }

      if (animationFrame) {
        return;
      }

      animationFrame = window.requestAnimationFrame(() => {
        animationFrame = null;
        updateFabVisibility();
      });
    };

    const handleScroll = () => scheduleUpdate(false);
    const handleWheel = () => scheduleUpdate(true);
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (
        ["ArrowDown", "ArrowUp", "End", "Home", "PageDown", "PageUp", " "].includes(event.key)
      ) {
        scheduleUpdate(true);
      }
    };

    setIsSaleFabVisible(true);
    window.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener("wheel", handleWheel, { passive: true });
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleScroll);
    desktopQuery.addEventListener("change", updateFabVisibility);

    return () => {
      if (animationFrame) {
        window.cancelAnimationFrame(animationFrame);
      }
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener("wheel", handleWheel);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleScroll);
      desktopQuery.removeEventListener("change", updateFabVisibility);
    };
  }, []);

  const openSaleSheet = () => {
    setSaleForm({
      ...EMPTY_SALE_FORM,
      client: { ...EMPTY_SALE_CLIENT },
    });
    setSaleError(null);
    setSaleClientSearch("");
    setSaleProductSearch("");
    setSaleStep(0);
    setShowSaleSheet(true);

    if (!saleOptionsLoaded && !isSaleOptionsLoading) {
      loadSaleOptions();
    }
  };

  // "Nueva venta" from the bottom bar's "+" menu (see BottomNav): open the sheet once, then consume it.
  useEffect(() => {
    if (pendingAction === "sale") {
      openSaleSheet();
      onActionHandled?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingAction]);

  const resetSaleForm = () => {
    setSaleForm({
      ...EMPTY_SALE_FORM,
      client: { ...EMPTY_SALE_CLIENT },
    });
    setSaleError(null);
    setSaleStep(0);
    setShowSaleSheet(false);
  };

  const selectedProduct = products.find((product) => product.id === Number(saleForm.productId));
  const selectedClient = clients.find((client) => client.id === Number(saleForm.clientId));
  const selectedAccount = saleForm.clientMode === "existing" ? selectedClient?.openAccount : null;
  const saleAmount = selectedProduct ? Number(selectedProduct.price) * Number(saleForm.quantity || 0) : null;
  const isAccountSale = saleForm.paymentMethod === ACCOUNT_PAYMENT;

  const normalizedClientSearch = normalizeSearch(saleClientSearch.trim());
  const matchingSaleClients = normalizedClientSearch
    ? clients.filter((client) =>
        [fullName(client), client.phone, client.documentId].some((value) =>
          normalizeSearch(value).includes(normalizedClientSearch)
        )
      )
    : clients;
  const saleClientLimit = normalizedClientSearch ? SALE_CLIENT_LIST_LIMIT : SALE_CLIENT_PREVIEW_LIMIT;
  const visibleSaleClients = matchingSaleClients.slice(0, saleClientLimit);
  if (selectedClient && !visibleSaleClients.includes(selectedClient)) {
    visibleSaleClients.unshift(selectedClient);
  }
  const hiddenSaleClientCount = Math.max(0, matchingSaleClients.length - saleClientLimit);

  const normalizedProductSearch = normalizeSearch(saleProductSearch.trim());
  const visibleSaleProducts = normalizedProductSearch
    ? products.filter((product) => normalizeSearch(product.name).includes(normalizedProductSearch))
    : products;

  const isSaleReady = Boolean(selectedProduct) && POSITIVE_INTEGER_PATTERN.test(saleForm.quantity);

  const saleSteps = SALE_STEPS;
  const currentSaleStep = saleSteps[saleStep] ?? "product";
  const isLastSaleStep = saleStep === saleSteps.length - 1;
  const isNewSaleClientValid =
    TEXT_ONLY_VALUE_PATTERN.test(saleForm.client.firstName.trim()) &&
    TEXT_ONLY_VALUE_PATTERN.test(saleForm.client.lastName.trim());
  const isAccountPaymentValid = !isAccountSale || (Boolean(selectedAccount) && !selectedAccount?.overdue);
  const isMixedPaymentValid =
    saleForm.paymentMethod !== "MIXTO" ||
    (saleForm.yapeAmount !== "" &&
      saleForm.cashAmount !== "" &&
      Number(saleForm.yapeAmount) >= 0 &&
      Number(saleForm.cashAmount) >= 0 &&
      toCents(saleForm.yapeAmount) + toCents(saleForm.cashAmount) === toCents(saleAmount));
  const saleStepReady = {
    client: saleForm.clientMode === "new" ? isNewSaleClientValid : true,
    product: Boolean(selectedProduct) && POSITIVE_INTEGER_PATTERN.test(saleForm.quantity),
    pay: isSaleReady && isMixedPaymentValid && isAccountPaymentValid,
  };
  const saleClientSummary =
    saleForm.clientMode === "new"
      ? `${saleForm.client.firstName} ${saleForm.client.lastName}`.trim() + " (nuevo)"
      : selectedClient
        ? fullName(selectedClient)
        : "Venta general";

  const goToSaleStep = (index: number) => {
    setSaleStepDirection(index > saleStep ? 1 : -1);
    setSaleError(null);
    setSaleStep(index);
  };

  const chooseNewSaleClient = () => {
    // A new client has no account yet, so "A cuenta" no longer applies.
    setSaleForm({
      ...saleForm,
      clientMode: "new",
      clientId: "",
      paymentMethod: isAccountSale ? "EFECTIVO" : saleForm.paymentMethod,
    });
  };

  const handleSaleMixedYapeChange = (value: string) => {
    const remaining = Math.max(0, toCents(saleAmount) - toCents(value)) / 100;
    setSaleForm({ ...saleForm, yapeAmount: value, cashAmount: value === "" ? "" : remaining.toFixed(2) });
  };

  const handleSaleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isLastSaleStep) {
      if (saleStepReady[currentSaleStep]) goToSaleStep(saleStep + 1);
      return;
    }
    setSaleError(null);
    setIsSaleSubmitting(true);

    try {
      let clientId = saleForm.clientId ? Number(saleForm.clientId) : null;

      if (!selectedProduct) {
        throw new Error("Selecciona un producto");
      }
      if (!POSITIVE_INTEGER_PATTERN.test(saleForm.quantity)) {
        throw new Error("La cantidad debe ser un número entero positivo");
      }
      const productQuantity = Number(saleForm.quantity);

      if (isAccountSale) {
        if (!selectedAccount) {
          throw new Error("El cliente no tiene una cuenta abierta. Ábrela desde Cuentas.");
        }
        if (selectedAccount.overdue) {
          throw new Error("La cuenta está vencida con saldo pendiente. Debe pagar antes de cargar más compras.");
        }
        await chargeAccount(
          selectedAccount.id,
          { productId: Number(saleForm.productId), quantity: productQuantity },
          handleUnauthorized
        );
      } else {
        let mixedPayment: { yapeAmount?: number; cashAmount?: number } = {};
        if (saleForm.paymentMethod === "MIXTO") {
          const yape = Number(saleForm.yapeAmount);
          const cash = Number(saleForm.cashAmount);
          if (
            saleForm.yapeAmount === "" ||
            saleForm.cashAmount === "" ||
            !Number.isFinite(yape) ||
            !Number.isFinite(cash) ||
            yape < 0 ||
            cash < 0
          ) {
            throw new Error("Ingresa el monto en Yape y en efectivo");
          }
          if (toCents(yape) + toCents(cash) !== toCents(saleAmount)) {
            throw new Error("La suma de Yape y efectivo debe ser igual al total");
          }
          mixedPayment = { yapeAmount: yape, cashAmount: cash };
        }

        if (saleForm.clientMode === "new") {
          const firstName = saleForm.client.firstName.trim();
          const lastName = saleForm.client.lastName.trim();
          const phone = saleForm.client.phone.trim();

          if (!firstName || !TEXT_ONLY_VALUE_PATTERN.test(firstName)) {
            throw new Error("Ingresa nombres solo con letras y espacios");
          }
          if (!lastName || !TEXT_ONLY_VALUE_PATTERN.test(lastName)) {
            throw new Error("Ingresa apellidos solo con letras y espacios");
          }
          if (phone && !NINE_DIGIT_PHONE_PATTERN.test(phone)) {
            throw new Error("El teléfono debe tener exactamente 9 dígitos");
          }

          const createdClient = await createClient(
            { firstName, lastName, phone: phone || null, documentId: "", active: true },
            handleUnauthorized
          );
          clientId = createdClient.id;
        }

        await sellProduct(
          {
            productId: Number(saleForm.productId),
            quantity: productQuantity,
            clientId,
            paymentMethod: saleForm.paymentMethod === ACCOUNT_PAYMENT ? "EFECTIVO" : saleForm.paymentMethod,
            ...mixedPayment,
          },
          handleUnauthorized
        );
      }

      resetSaleForm();
      await loadDashboard();
      loadSaleOptions();
    } catch (err) {
      setSaleError(err instanceof Error ? err.message : "Error al registrar venta");
    } finally {
      setIsSaleSubmitting(false);
    }
  };

  const handleExistingSaleClientChange = (clientId: string) => {
    const client = clients.find((currentClient) => currentClient.id === Number(clientId));
    setSaleForm({
      ...saleForm,
      clientMode: "existing",
      clientId,
      // "A cuenta" only makes sense for a client with an open, not overdue account.
      paymentMethod:
        isAccountSale && (!client?.openAccount || client.openAccount.overdue) ? "EFECTIVO" : saleForm.paymentMethod,
    });
  };

  return (
    <div className="flex flex-col gap-5 sm:gap-6">
      <Sheet
        open={showSaleSheet}
        onOpenChange={(open) => {
          if (!open) {
            resetSaleForm();
          } else {
            openSaleSheet();
          }
        }}
      >
        <SheetContent presentation="card" className="h-[92dvh] gap-0 overflow-hidden pb-0">
          {/* Navigation bar: back, step title, progress */}
          <div className="shrink-0 px-4 pt-2 pb-3">
            <div className="flex h-11 items-center gap-2 pr-10">
              {saleStep > 0 ? (
                <button
                  type="button"
                  onClick={() => goToSaleStep(saleStep - 1)}
                  className="-ml-2 flex h-10 items-center gap-0.5 rounded-full pr-3 pl-1 text-base text-primary outline-none active:opacity-60 focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <ChevronLeft className="size-5" weight="bold" />
                  Atrás
                </button>
              ) : (
                <span className="text-[13px] font-medium uppercase tracking-wide text-muted-foreground">
                  Nueva venta
                </span>
              )}
            </div>
            <SheetTitle className="mt-1 text-2xl font-bold tracking-tight">
              {SALE_STEP_TITLES[currentSaleStep]}
            </SheetTitle>
            <SheetDescription className="sr-only">
              Paso {saleStep + 1} de {saleSteps.length}
            </SheetDescription>
            <div className="mt-3 flex gap-1.5" aria-hidden="true">
              {saleSteps.map((step, index) => (
                <span
                  key={step}
                  className={cn(
                    "h-1 flex-1 rounded-full transition-colors duration-300",
                    index <= saleStep ? "bg-primary" : "bg-foreground/10"
                  )}
                />
              ))}
            </div>
          </div>

          <form onSubmit={handleSaleSubmit} className="flex min-h-0 flex-1 flex-col">
            <div
              key={currentSaleStep}
              className={cn(
                "flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 pt-2 pb-6 animate-in fade-in-0 duration-300",
                saleStepDirection > 0 ? "slide-in-from-right-8" : "slide-in-from-left-8"
              )}
            >
              {isSaleOptionsLoading && (
                <div className="flex items-center gap-2 rounded-2xl bg-card px-4 py-3 text-sm text-muted-foreground shadow-soft">
                  <Loader2 className="size-4 animate-spin" />
                  Cargando clientes y productos...
                </div>
              )}

              {currentSaleStep === "client" && (
                <>
                  <SearchField
                    id="saleClientSearch"
                    value={saleClientSearch}
                    onChange={setSaleClientSearch}
                    placeholder="Buscar por nombre, teléfono o DNI"
                  />
                  <div role="radiogroup" aria-label="Cliente" className={choiceGroupClass}>
                    {!saleClientSearch && (
                      <ChoiceCard
                        selected={saleForm.clientMode === "existing" && !saleForm.clientId}
                        onSelect={() => handleExistingSaleClientChange("")}
                        title="Venta general"
                        subtitle="Sin asociar a un cliente"
                        leading={
                          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-foreground/6 text-muted-foreground">
                            <ShoppingCart className="size-4" />
                          </span>
                        }
                      />
                    )}
                    {!saleClientSearch && (
                      <ChoiceCard
                        selected={saleForm.clientMode === "new"}
                        onSelect={chooseNewSaleClient}
                        title="Cliente nuevo"
                        subtitle="Registrarlo ahora"
                        leading={
                          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/12 text-primary">
                            <UserPlus className="size-4.5" weight="bold" />
                          </span>
                        }
                      />
                    )}
                    {saleForm.clientMode === "new" && !saleClientSearch && (
                      <div className="divide-y divide-border/60 bg-foreground/[0.02]">
                        <FormRow label="Nombres" htmlFor="saleFirstName">
                          <input
                            id="saleFirstName"
                            className={fieldInputClass}
                            placeholder="Obligatorio"
                            autoComplete="off"
                            autoFocus
                            value={saleForm.client.firstName}
                            onChange={(event) =>
                              setSaleForm({
                                ...saleForm,
                                client: { ...saleForm.client, firstName: sanitizeTextInput(event.target.value) },
                              })
                            }
                          />
                        </FormRow>
                        <FormRow label="Apellidos" htmlFor="saleLastName">
                          <input
                            id="saleLastName"
                            className={fieldInputClass}
                            placeholder="Obligatorio"
                            autoComplete="off"
                            value={saleForm.client.lastName}
                            onChange={(event) =>
                              setSaleForm({
                                ...saleForm,
                                client: { ...saleForm.client, lastName: sanitizeTextInput(event.target.value) },
                              })
                            }
                          />
                        </FormRow>
                        <FormRow label="Teléfono" htmlFor="salePhone">
                          <input
                            id="salePhone"
                            type="tel"
                            inputMode="numeric"
                            maxLength={9}
                            className={cn(fieldInputClass, "tabular-nums")}
                            placeholder="Opcional"
                            value={saleForm.client.phone}
                            onChange={(event) =>
                              setSaleForm({
                                ...saleForm,
                                client: { ...saleForm.client, phone: sanitizePhoneInput(event.target.value) },
                              })
                            }
                          />
                        </FormRow>
                      </div>
                    )}
                    {visibleSaleClients.map((client) => {
                      const account = client.openAccount;
                      const subtitle =
                        client.active === false
                          ? "Inactivo"
                          : account
                            ? `Cuenta: debe ${formatCurrency(account.balance)} · ${dueLabel(account)}`
                            : "Sin cuenta";
                      return (
                        <ChoiceCard
                          key={client.id}
                          selected={saleForm.clientMode === "existing" && saleForm.clientId === String(client.id)}
                          onSelect={() => handleExistingSaleClientChange(String(client.id))}
                          title={fullName(client)}
                          subtitle={subtitle}
                          leading={
                            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-ios-blue/12 text-xs font-semibold text-ios-blue">
                              {getInitials(fullName(client))}
                            </span>
                          }
                        />
                      );
                    })}
                  </div>
                  {!isSaleOptionsLoading && saleClientSearch && visibleSaleClients.length === 0 && (
                    <p className="px-4 text-[13px] text-muted-foreground">
                      Ningún cliente coincide. Borra la búsqueda para registrar uno nuevo.
                    </p>
                  )}
                  {hiddenSaleClientCount > 0 && (
                    <p className="px-4 text-[13px] text-muted-foreground">
                      Hay {hiddenSaleClientCount} clientes más: escribe su nombre para encontrarlo.
                    </p>
                  )}
                </>
              )}

              {currentSaleStep === "product" && (
                <>
                  <SearchField
                    id="saleProductSearch"
                    value={saleProductSearch}
                    onChange={setSaleProductSearch}
                    placeholder="Buscar producto"
                  />
                  {visibleSaleProducts.length > 0 && (
                    <div role="radiogroup" aria-label="Producto" className={choiceGroupClass}>
                      {visibleSaleProducts.map((product) => {
                        const outOfStock = Number(product.stock) <= 0;
                        return (
                          <ChoiceCard
                            key={product.id}
                            selected={saleForm.productId === String(product.id)}
                            disabled={outOfStock}
                            onSelect={() =>
                              setSaleForm({ ...saleForm, productId: String(product.id), quantity: "1" })
                            }
                            title={product.name}
                            subtitle={outOfStock ? "Agotado" : `${product.stock} en stock`}
                            aside={formatCurrency(product.price)}
                            leading={
                              <span
                                className={cn(
                                  "flex size-9 shrink-0 items-center justify-center rounded-full",
                                  outOfStock ? "bg-foreground/6 text-muted-foreground" : "bg-ios-pink/12 text-ios-pink"
                                )}
                              >
                                <Package className="size-4.5" weight="fill" />
                              </span>
                            }
                          />
                        );
                      })}
                    </div>
                  )}
                  {!isSaleOptionsLoading && visibleSaleProducts.length === 0 && (
                    <p className="px-4 text-[13px] text-muted-foreground">
                      {saleProductSearch ? "Ningún producto coincide." : "No hay productos."}
                    </p>
                  )}
                  {selectedProduct && (
                    <FormSection title="Cantidad">
                      <div className="flex min-h-12 items-center justify-between gap-3 px-4 py-1.5">
                        <span className="truncate text-base">{selectedProduct.name}</span>
                        <QuantityStepper
                          value={saleForm.quantity}
                          max={Number(selectedProduct.stock) || undefined}
                          onChange={(quantity) => setSaleForm({ ...saleForm, quantity })}
                        />
                      </div>
                    </FormSection>
                  )}
                </>
              )}

              {currentSaleStep === "pay" && (
                <>
                  <FormSection title="Resumen">
                    <div className="flex min-h-12 items-center justify-between gap-3 px-4 py-2">
                      <span className="text-base">Cliente</span>
                      <span className="min-w-0 truncate text-right text-base text-muted-foreground">
                        {saleClientSummary}
                      </span>
                    </div>
                    {selectedProduct && (
                      <div className="flex min-h-12 items-center justify-between gap-3 px-4 py-2">
                        <span className="min-w-0 truncate text-base">{selectedProduct.name}</span>
                        <span className="text-base text-muted-foreground tabular-nums">× {saleForm.quantity}</span>
                      </div>
                    )}
                  </FormSection>

                  <section className="space-y-1.5">
                    <h3 className="px-4 text-[13px] font-medium uppercase tracking-wide text-muted-foreground">
                      ¿Cómo paga?
                    </h3>
                    <div role="radiogroup" aria-label="Forma de pago" className={choiceGroupClass}>
                      {[
                        ...(saleForm.clientMode === "existing" && saleForm.clientId
                          ? [
                              {
                                value: ACCOUNT_PAYMENT as SalePayment,
                                label: "A cuenta",
                                description: !selectedAccount
                                  ? "El cliente no tiene una cuenta abierta"
                                  : selectedAccount.overdue
                                    ? "Cuenta vencida: debe pagar su saldo primero"
                                    : `Paga después · debe ${formatCurrency(selectedAccount.balance)}`,
                                icon: WalletCards,
                                tint: "bg-ios-orange/14 text-ios-orange",
                                disabled: !selectedAccount || selectedAccount.overdue,
                              },
                            ]
                          : []),
                        ...SALE_PAYMENT_OPTIONS,
                      ].map((option) => {
                        const Icon = option.icon;
                        return (
                          <ChoiceCard
                            key={option.value}
                            selected={saleForm.paymentMethod === option.value}
                            disabled={option.disabled}
                            onSelect={() =>
                              setSaleForm({ ...saleForm, paymentMethod: option.value, yapeAmount: "", cashAmount: "" })
                            }
                            title={option.label}
                            subtitle={option.description}
                            leading={
                              <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-full", option.tint)}>
                                <Icon className="size-4.5" weight="fill" />
                              </span>
                            }
                          />
                        );
                      })}
                    </div>
                  </section>

                  {saleForm.paymentMethod === "MIXTO" && (
                    <FormSection
                      title="Cuánto por cada uno"
                      footer="Escribe lo que paga por Yape; el efectivo se calcula solo."
                    >
                      <FormRow label="Por Yape" htmlFor="saleYapeAmount">
                        <span className="text-base text-muted-foreground">S/</span>
                        <input
                          id="saleYapeAmount"
                          type="number"
                          inputMode="decimal"
                          min="0"
                          step="0.01"
                          placeholder="0.00"
                          autoFocus
                          className={cn(fieldInputClass, "tabular-nums")}
                          value={saleForm.yapeAmount}
                          onChange={(event) => handleSaleMixedYapeChange(event.target.value)}
                        />
                      </FormRow>
                      <div className="flex min-h-12 items-center justify-between gap-3 px-4">
                        <span className="text-base">En efectivo</span>
                        <span className="text-base text-muted-foreground tabular-nums">
                          {formatCurrency(saleForm.cashAmount || 0)}
                        </span>
                      </div>
                    </FormSection>
                  )}
                </>
              )}
            </div>

            {(
              <div className="shrink-0 space-y-3 border-t border-border/60 px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
                {saleError && (
                  <p className="px-1 text-sm text-destructive" role="alert">
                    {saleError}
                  </p>
                )}
                <div className="flex items-center gap-4">
                  <div className="min-w-0 flex-1 pl-1">
                    <p className="text-[13px] text-muted-foreground">Total</p>
                    <p className="truncate text-2xl font-bold tracking-tight tabular-nums">
                      {formatCurrency(saleAmount ?? 0)}
                    </p>
                  </div>
                  {isLastSaleStep ? (
                    <Button
                      type="submit"
                      className="h-12 rounded-2xl px-6 text-base"
                      disabled={isSaleSubmitting || isSaleOptionsLoading || !saleStepReady.pay}
                    >
                      {isSaleSubmitting ? <Loader2 className="size-5 animate-spin" /> : <CheckCircle2 className="size-5" weight="fill" />}
                      {isSaleSubmitting ? "Registrando..." : isAccountSale ? "Cargar a la cuenta" : "Registrar venta"}
                    </Button>
                  ) : (
                    <Button
                      type="submit"
                      className="h-12 rounded-2xl px-6 text-base"
                      disabled={!saleStepReady[currentSaleStep]}
                    >
                      Continuar
                      <ChevronRight className="size-5" weight="bold" />
                    </Button>
                  )}
                </div>
              </div>
            )}
          </form>
        </SheetContent>
      </Sheet>

      {error && (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      )}

      <section aria-labelledby="dashboard-greeting" className="space-y-1">
        <p className="text-sm font-semibold text-muted-foreground uppercase">
          {longDateFormatter.format(new Date())}
        </p>
        <h2 id="dashboard-greeting" className="text-2xl font-bold tracking-tight sm:text-3xl">
          {greetingFor(new Date())}
          {firstName ? `, ${firstName}` : ""}
        </h2>
      </section>

      <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">
        <button
          type="button"
          onClick={onNavigate ? () => onNavigate("movements") : undefined}
          className="hero-today flex min-h-44 min-w-0 flex-col justify-between gap-5 rounded-3xl p-5 text-left transition-transform outline-none active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-ring sm:p-6"
        >
          <div className="flex w-full items-center gap-2 text-sm font-semibold text-white/85">
            <TrendingUp className="size-4.5" weight="bold" />
            <span className="flex-1">Ingresos</span>
            <ChevronRight className="size-4 text-white/70" weight="bold" />
          </div>
          <div className="min-w-0">
            {isLoading ? (
              <Skeleton className="h-12 w-48 rounded-xl bg-white/20" />
            ) : (
              <p className="truncate text-4xl font-bold tracking-tight tabular-nums xl:text-5xl">
                {formatCurrency(data?.todayRevenue ?? 0)}
              </p>
            )}
            <p className="mt-1 text-sm text-white/75">Ventas de hoy</p>
          </div>
        </button>

        {isLoading ? (
          <Skeleton className="h-44 rounded-3xl" />
        ) : (
          <HealthCard
            className="min-h-44 justify-between"
            tint="orange"
            icon={Activity}
            label="Cuentas activas"
            value={data?.activeAccounts ?? 0}
            detail={`${formatCurrency(data?.pendingBalance ?? 0)} por cobrar`}
            onClick={onNavigate ? () => onNavigate("accounts") : undefined}
          >
            <ProgressRing value={activeAccountRate} size={80} stroke={10} tint="orange" />
          </HealthCard>
        )}
      </div>

      <section aria-labelledby="dashboard-expiring" className="space-y-2">
        <div className="flex items-center justify-between gap-3 px-4">
          <h2
            id="dashboard-expiring"
            className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase"
          >
            <Hourglass className="size-3.5" weight="fill" />
            Por vencer esta semana
            {dueThisWeek.length > 0 && (
              <span className="rounded-full bg-ios-red/12 px-1.5 text-[11px] text-ios-red tabular-nums">
                {dueThisWeek.length}
              </span>
            )}
          </h2>
          {onNavigate && dueThisWeek.length > EXPIRING_VISIBLE && (
            <button
              type="button"
              onClick={() => onNavigate("accounts")}
              className="text-sm font-medium text-primary outline-none focus-visible:underline"
            >
              Ver todos
            </button>
          )}
        </div>
        <div className="rounded-3xl bg-card px-4 py-2 shadow-soft sm:px-5">
          {isLoading ? (
            <div className="space-y-3 py-2">
              {Array.from({ length: 3 }).map((_, index) => (
                <Skeleton key={index} className="h-12 w-full rounded-xl" />
              ))}
            </div>
          ) : dueThisWeek.length ? (
            <ul>
              {dueThisWeek.slice(0, EXPIRING_VISIBLE).map((account) => (
                <ExpiringRow key={account.id} account={account} onOpen={() => onNavigate?.("accounts")} />
              ))}
            </ul>
          ) : (
            <p className="py-4 text-sm text-muted-foreground">
              Ninguna cuenta vence en los próximos {EXPIRING_WINDOW_DAYS} días.
            </p>
          )}
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        {isLoading ? (
          Array.from({ length: 2 }).map((_, index) => (
            <Skeleton key={index} className="h-32 rounded-3xl" />
          ))
        ) : (
          <>
            <HealthCard
              tint="blue"
              icon={Users}
              label="Clientes"
              value={data?.totalClients ?? 0}
              detail="Registrados"
              onClick={onNavigate ? () => onNavigate("clients") : undefined}
            />
            <HealthCard
              tint="pink"
              icon={Package}
              label="Productos"
              value={data?.totalProducts ?? 0}
              detail="En catálogo"
              onClick={onNavigate ? () => onNavigate("products") : undefined}
            />
          </>
        )}
      </div>

      <section aria-labelledby="dashboard-movements" className="space-y-2">
        <div className="flex items-center justify-between gap-3 px-4">
          <h2
            id="dashboard-movements"
            className="text-xs font-semibold tracking-wide text-muted-foreground uppercase"
          >
            Movimientos recientes
          </h2>
          {onNavigate && recentMovements.length > 0 && (
            <button
              type="button"
              onClick={() => onNavigate("movements")}
              className="text-sm font-medium text-primary outline-none focus-visible:underline"
            >
              Ver todos
            </button>
          )}
        </div>
        <div className="rounded-3xl bg-card px-4 py-2 shadow-soft sm:px-5">
          {isLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 5 }).map((_, index) => (
                <Skeleton key={index} className="h-14 w-full rounded-xl" />
              ))}
            </div>
          ) : data?.recentMovements?.length ? (
            <>
              <ul className="-my-1">
                {recentMovements.slice(0, RECENT_MOVEMENTS_PAGE_SIZE).map((movement) => (
                  <MovementRow
                    compact
                    key={movement.id}
                    movement={movement}
                    canVoid={canVoidMovements}
                    canViewAudit={canViewAudit}
                    onChanged={loadDashboard}
                  />
                ))}
              </ul>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              Aún no hay movimientos registrados.
            </p>
          )}
        </div>
      </section>
    </div>
  );
}

export default Dashboard;
