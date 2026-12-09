import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import type { AccountSummaryResponse, ClientResponse, ProductResponse } from "@/types/api";
import type { PendingAction } from "@/next/components/nav-items";
import { isManagerRole, isOwnerRole } from "@/lib/roles";
import {
  CheckCircle2,
  ChevronRight,
  MessageCircle,
  Pencil,
  Trash2,
  UserPlus,
  WalletCards,
  type AppIcon,
} from "@/next/components/icons";
import { AccountDetailSheet, OpenAccountSheet } from "@/next/pages/Accounts";
import DeleteConfirmationDialog from "@/next/components/DeleteConfirmationDialog";
import FilterTabs from "@/next/components/FilterTabs";
import {
  fieldInputClass,
  FormRow,
  FormSection,
  groupRowClass,
  IosSwitch,
  SheetIntro,
  SheetSubmit,
} from "@/next/components/ios-form";
import { TINTS } from "@/next/components/movements";
import { getInitials } from "@/next/components/sale/SaleFormParts";
import { Button } from "@/next/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/next/components/ui/sheet";
import { Skeleton } from "@/next/components/ui/skeleton";
import { useAuth } from "@/contexts/AuthContext";
import {
  createClient,
  deleteClient,
  listAccounts,
  listClients,
  listProducts,
  markAccountReminded,
  updateClient,
} from "@/lib/api";
import { accountTint, buildAccountReminderUrl, dueLabel, dueTone, type DueTone } from "@/lib/accounts";
import { ACCOUNT_STATUS_LABELS, formatCurrency, formatDate, fullName } from "@/lib/constants";
import { normalizeSearch } from "@/lib/search";
import { cn } from "@/lib/utils";

type ClientForm = {
  firstName: string;
  lastName: string;
  phone: string;
  documentId: string;
  active: boolean;
};

type ClientFilter = "all" | "expiring" | "without";

const EMPTY_CLIENT: ClientForm = { firstName: "", lastName: "", phone: "", documentId: "", active: true };

const CLIENTS_PAGE_SIZE = 20;
const DUE_SOON_DAYS = 7;
const CLIENT_FILTERS: { value: ClientFilter; label: string }[] = [
  { value: "all", label: "Todos" },
  { value: "expiring", label: "Por vencer" },
  { value: "without", label: "Sin cuenta" },
];

const TEXT_ONLY_INPUT_PATTERN = /[^\p{L}\s]/gu;
const TEXT_ONLY_VALUE_PATTERN = /^[\p{L}\s]+$/u;
const NINE_DIGIT_PHONE_PATTERN = /^\d{9}$/;

function sanitizeTextInput(value: string) {
  return value.replace(TEXT_ONLY_INPUT_PATTERN, "");
}

function sanitizePhoneInput(value: string) {
  return value.replace(/\D/g, "").slice(0, 9);
}

const DUE_DOTS: Record<DueTone, string> = {
  green: "bg-ios-green",
  orange: "bg-ios-orange",
  red: "bg-ios-red",
  gray: "bg-muted-foreground/50",
};

/** A client's account in one readable line: what they owe and when they pay, or "Sin cuenta". */
function AccountPill({ client }: { client: ClientResponse }) {
  const account = client.openAccount;
  if (!account) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-foreground/6 px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
        <span className="size-1.5 shrink-0 rounded-full bg-muted-foreground/50" aria-hidden="true" />
        Sin cuenta
      </span>
    );
  }
  const tone = dueTone(account);
  return (
    <span
      className={cn(
        "inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium",
        TINTS[tone].soft
      )}
    >
      <span className={cn("size-1.5 shrink-0 rounded-full", DUE_DOTS[tone])} aria-hidden="true" />
      <span className="truncate">
        Debe {formatCurrency(account.balance)} · {dueLabel(account)}
      </span>
    </span>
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

/**
 * Clientes: the registered customers and their accounts. A client with an open account shows what
 * they owe and when they pay; the card keeps the history of past accounts (paid or cancelled).
 */
type ClientsProps = {
  searchQuery?: string;
  pendingAction?: PendingAction | null;
  onActionHandled?: () => void;
};

function Clients({ searchQuery = "", pendingAction = null, onActionHandled }: ClientsProps) {
  const { logout, user } = useAuth();
  const canManageClients = isManagerRole(user?.role);
  const canViewAudit = canManageClients;
  // Deleting a client can't be undone: owner (and sudo) only.
  const canDeleteClients = isOwnerRole(user?.role);

  const [clients, setClients] = useState<ClientResponse[]>([]);
  const [products, setProducts] = useState<ProductResponse[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ClientResponse | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showClientForm, setShowClientForm] = useState(false);
  const [editingClient, setEditingClient] = useState<ClientResponse | null>(null);
  const [clientForm, setClientForm] = useState<ClientForm>(EMPTY_CLIENT);
  const [clientFilter, setClientFilter] = useState<ClientFilter>("all");
  const [visibleClientCount, setVisibleClientCount] = useState(CLIENTS_PAGE_SIZE);
  const [detailClientId, setDetailClientId] = useState<number | null>(null);
  const [history, setHistory] = useState<AccountSummaryResponse[]>([]);
  const [isHistoryLoading, setIsHistoryLoading] = useState(false);
  const [accountId, setAccountId] = useState<number | null>(null);
  const [openingAccountFor, setOpeningAccountFor] = useState<number | null>(null);
  const [updatingClientStatusId, setUpdatingClientStatusId] = useState<number | null>(null);

  const handleUnauthorized = useCallback(() => {
    logout();
  }, [logout]);

  const loadData = useCallback(async () => {
    setError(null);
    setIsLoading(true);
    try {
      const [clientsData, productsData] = await Promise.all([
        listClients(handleUnauthorized),
        listProducts(handleUnauthorized),
      ]);
      setClients(clientsData);
      setProducts(productsData);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al cargar datos");
    } finally {
      setIsLoading(false);
    }
  }, [handleUnauthorized]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Accounts that need attention first (soonest due), then the rest alphabetically.
  const sortedClients = useMemo(() => {
    const normalizedSearch = normalizeSearch(searchQuery.trim());
    const matching = normalizedSearch
      ? clients.filter((client) =>
          [fullName(client), client.phone, client.documentId]
            .filter(Boolean)
            .some((value) => normalizeSearch(value).includes(normalizedSearch))
        )
      : clients;

    return [...matching].sort((a, b) => {
      const aDays = a.openAccount ? a.openAccount.daysUntilDue : Number.POSITIVE_INFINITY;
      const bDays = b.openAccount ? b.openAccount.daysUntilDue : Number.POSITIVE_INFINITY;
      if (aDays !== bDays) return aDays - bDays;
      return fullName(a).localeCompare(fullName(b), "es");
    });
  }, [clients, searchQuery]);

  const filteredClients = useMemo(() => {
    if (clientFilter === "expiring") {
      return sortedClients.filter(
        (client) =>
          client.openAccount &&
          Number(client.openAccount.balance) > 0 &&
          client.openAccount.daysUntilDue <= DUE_SOON_DAYS
      );
    }
    if (clientFilter === "without") {
      return sortedClients.filter((client) => !client.openAccount);
    }
    return sortedClients;
  }, [sortedClients, clientFilter]);

  const visibleClients = filteredClients.slice(0, visibleClientCount);
  const hiddenClientCount = filteredClients.length - visibleClients.length;
  const detailClient = clients.find((client) => client.id === detailClientId) ?? null;

  useEffect(() => {
    setVisibleClientCount(CLIENTS_PAGE_SIZE);
  }, [searchQuery, clientFilter]);

  // Past and present accounts of the client whose card is open.
  const loadHistory = useCallback(
    async (clientId: number) => {
      setIsHistoryLoading(true);
      try {
        setHistory(await listAccounts({ clientId }, handleUnauthorized));
      } catch {
        setHistory([]);
      } finally {
        setIsHistoryLoading(false);
      }
    },
    [handleUnauthorized]
  );

  useEffect(() => {
    if (detailClientId) {
      loadHistory(detailClientId);
    } else {
      setHistory([]);
    }
  }, [detailClientId, loadHistory]);

  const resetClientForm = () => {
    setClientForm(EMPTY_CLIENT);
    setEditingClient(null);
    setShowClientForm(false);
    setFormError(null);
  };

  const openEditClient = (client: ClientResponse) => {
    setEditingClient(client);
    setClientForm({
      firstName: client.firstName,
      lastName: client.lastName,
      phone: client.phone ?? "",
      documentId: client.documentId ?? "",
      active: client.active !== false,
    });
    setShowClientForm(true);
    setFormError(null);
  };

  // "Nuevo cliente" from the bottom bar's "+" menu (see BottomNav): open the form once, then consume it.
  useEffect(() => {
    if (pendingAction !== "newClient") return;
    if (canManageClients) {
      resetClientForm();
      setShowClientForm(true);
    }
    onActionHandled?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingAction]);

  const handleClientSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    setIsSubmitting(true);

    try {
      const firstName = clientForm.firstName.trim();
      const lastName = clientForm.lastName.trim();
      const phone = clientForm.phone.trim();

      if (!firstName || !TEXT_ONLY_VALUE_PATTERN.test(firstName)) {
        throw new Error("Ingresa nombres solo con letras y espacios");
      }
      if (!lastName || !TEXT_ONLY_VALUE_PATTERN.test(lastName)) {
        throw new Error("Ingresa apellidos solo con letras y espacios");
      }
      if (phone && !NINE_DIGIT_PHONE_PATTERN.test(phone)) {
        throw new Error("El teléfono debe tener exactamente 9 dígitos");
      }

      const payload = {
        ...clientForm,
        firstName,
        lastName,
        phone: phone || null,
        documentId: clientForm.documentId.trim() || "",
      };

      if (editingClient) {
        await updateClient(editingClient.id, payload, handleUnauthorized);
      } else {
        await createClient(payload, handleUnauthorized);
      }
      resetClientForm();
      await loadData();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Error al guardar cliente");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteClient = async (client: ClientResponse) => {
    setDeleteError(null);
    setIsDeleting(true);
    try {
      await deleteClient(client.id, handleUnauthorized);
      setDeleteTarget(null);
      setDetailClientId(null);
      await loadData();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Error al eliminar cliente");
    } finally {
      setIsDeleting(false);
    }
  };

  const handleClientStatusChange = async (client: ClientResponse) => {
    const nextActive = !(client.active !== false);
    setUpdatingClientStatusId(client.id);
    setError(null);
    setClients((current) => current.map((item) => (item.id === client.id ? { ...item, active: nextActive } : item)));

    try {
      await updateClient(
        client.id,
        {
          firstName: client.firstName,
          lastName: client.lastName,
          phone: client.phone ?? "",
          documentId: client.documentId ?? "",
          active: nextActive,
        },
        handleUnauthorized
      );
    } catch (err) {
      setClients((current) => current.map((item) => (item.id === client.id ? { ...item, active: !nextActive } : item)));
      setError(err instanceof Error ? err.message : "Error al actualizar estado del cliente");
    } finally {
      setUpdatingClientStatusId(null);
    }
  };

  // Actions started from the client card close it first, so their own sheet is the only one open.
  const fromDetail = (action: () => void) => () => {
    setDetailClientId(null);
    action();
  };

  const whatsappDisabledReason = (client: ClientResponse) => {
    if (!client.openAccount) return "Cliente sin cuenta abierta";
    if (!client.phone) return "Cliente sin teléfono";
    if (!buildAccountReminderUrl(client.openAccount)) {
      return Number(client.openAccount.balance) > 0 ? "Teléfono no válido para WhatsApp" : "La cuenta no tiene saldo";
    }
    return null;
  };

  return (
    <div className="flex flex-col gap-4">
      {error && (
        <p className="px-1 text-sm text-destructive" role="alert">
          {error}
        </p>
      )}

      <DeleteConfirmationDialog
        open={Boolean(deleteTarget)}
        title="Eliminar cliente"
        description={deleteTarget ? `Esta acción eliminará a ${fullName(deleteTarget)}.` : ""}
        error={deleteError}
        isSubmitting={isDeleting}
        onCancel={() => {
          setDeleteTarget(null);
          setDeleteError(null);
        }}
        onConfirm={() => deleteTarget && handleDeleteClient(deleteTarget)}
      />

      <section aria-label="Clientes" className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-1">
          <FilterTabs ariaLabel="Filtrar clientes" options={CLIENT_FILTERS} value={clientFilter} onChange={setClientFilter} />
          <div className="flex items-center gap-3">
            {!isLoading && (
              <span className="text-sm text-muted-foreground tabular-nums">
                {filteredClients.length} {filteredClients.length === 1 ? "cliente" : "clientes"}
              </span>
            )}
            {canManageClients && (
              <Button
                className="hidden h-9 rounded-full px-4 lg:inline-flex"
                onClick={() => {
                  resetClientForm();
                  setShowClientForm(true);
                }}
              >
                <UserPlus />
                Nuevo cliente
              </Button>
            )}
          </div>
        </div>

        <div className="rounded-3xl bg-card px-4 py-2 shadow-soft sm:px-5">
          {isLoading ? (
            <div className="space-y-3 py-2">
              {Array.from({ length: 6 }).map((_, index) => (
                <Skeleton key={index} className="h-12 w-full rounded-xl" />
              ))}
            </div>
          ) : visibleClients.length ? (
            <ul>
              {visibleClients.map((client) => {
                const isInactive = client.active === false;
                const reminderUrl = client.openAccount ? buildAccountReminderUrl(client.openAccount) : null;

                return (
                  <li key={client.id} className="group/row flex items-center gap-3 sm:gap-4">
                    <span
                      className={cn(
                        "flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold",
                        isInactive ? "bg-foreground/6 text-muted-foreground" : "bg-ios-blue/12 text-ios-blue"
                      )}
                      aria-hidden="true"
                    >
                      {getInitials(fullName(client))}
                    </span>
                    <div className="flex min-w-0 flex-1 items-center gap-2 border-b border-border/70 py-3 group-last/row:border-0">
                      <button
                        type="button"
                        onClick={() => setDetailClientId(client.id)}
                        className="min-w-0 flex-1 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        aria-label={`Ver ficha de ${fullName(client)}`}
                      >
                        <p className={cn("truncate font-medium", isInactive && "text-muted-foreground")}>
                          {fullName(client)}
                          {isInactive && <span className="ml-2 text-xs font-normal">· Inactivo</span>}
                        </p>
                        <div className="mt-0.5 flex min-w-0 items-center gap-2">
                          <AccountPill client={client} />
                          {canViewAudit && (
                            <span className="hidden truncate text-xs text-muted-foreground md:inline">
                              por {client.createdByName ?? "—"}
                            </span>
                          )}
                        </div>
                      </button>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {reminderUrl && (
                          <a
                            href={reminderUrl}
                            target="_blank"
                            rel="noreferrer"
                            aria-label={`Enviar recordatorio por WhatsApp a ${fullName(client)}`}
                            title="Recordatorio por WhatsApp"
                            onClick={() => client.openAccount && markAccountReminded(client.openAccount.id, handleUnauthorized).catch(() => {})}
                            className={cn(
                              "flex size-9 items-center justify-center rounded-full transition-transform outline-none active:scale-90 focus-visible:ring-2 focus-visible:ring-ring",
                              TINTS.green.soft
                            )}
                          >
                            <MessageCircle className="size-5" weight="fill" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => setDetailClientId(client.id)}
                          className="flex size-8 items-center justify-center rounded-full text-muted-foreground/70 outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          aria-label={`Más opciones de ${fullName(client)}`}
                        >
                          <ChevronRight className="size-4.5" weight="bold" />
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="py-4 text-sm text-muted-foreground">
              {searchQuery.trim()
                ? "No hay clientes que coincidan con la búsqueda."
                : clientFilter === "expiring"
                  ? "Ningún cliente tiene una cuenta por vencer."
                  : clientFilter === "without"
                    ? "Todos los clientes tienen una cuenta abierta."
                    : "No hay clientes registrados."}
            </p>
          )}
        </div>

        {hiddenClientCount > 0 && (
          <button
            type="button"
            onClick={() => setVisibleClientCount((count) => count + CLIENTS_PAGE_SIZE)}
            className="h-12 w-full rounded-2xl bg-card text-base font-medium text-primary shadow-soft transition-transform outline-none active:scale-[0.99] focus-visible:ring-2 focus-visible:ring-ring"
          >
            Ver más ({hiddenClientCount})
          </button>
        )}
      </section>

      {/* Client card: same layout as before (avatar, contact, state, quick actions), now with the account. */}
      <Sheet open={Boolean(detailClient)} onOpenChange={(open) => !open && setDetailClientId(null)}>
        <SheetContent presentation="card">
          {detailClient && (
            <>
              <SheetHeader className="items-center gap-2 px-12 pt-2 text-center">
                <span
                  className={cn(
                    "flex size-20 items-center justify-center rounded-full text-2xl font-semibold",
                    detailClient.active === false ? "bg-foreground/6 text-muted-foreground" : "bg-ios-blue/12 text-ios-blue"
                  )}
                  aria-hidden="true"
                >
                  {getInitials(fullName(detailClient))}
                </span>
                <SheetTitle className="text-xl font-semibold tracking-tight">{fullName(detailClient)}</SheetTitle>
                <SheetDescription>
                  {[detailClient.phone || "Sin teléfono", detailClient.documentId].filter(Boolean).join(" · ")}
                </SheetDescription>
                <AccountPill client={detailClient} />
              </SheetHeader>

              <div className="grid gap-5 px-4 pb-6">
                <div className="grid grid-cols-3 gap-2">
                  {([
                    {
                      key: "account",
                      label: detailClient.openAccount ? "Ver cuenta" : "Abrir cuenta",
                      icon: WalletCards,
                      reason:
                        !detailClient.openAccount && detailClient.active === false ? "Cliente inactivo" : null,
                      onClick: detailClient.openAccount
                        ? fromDetail(() => detailClient.openAccount && setAccountId(detailClient.openAccount.id))
                        : fromDetail(() => setOpeningAccountFor(detailClient.id)),
                    },
                    {
                      key: "whatsapp",
                      label: "WhatsApp",
                      icon: MessageCircle,
                      reason: whatsappDisabledReason(detailClient),
                      onClick: () => {
                        const url = detailClient.openAccount ? buildAccountReminderUrl(detailClient.openAccount) : null;
                        if (url) {
                          window.open(url, "_blank", "noopener,noreferrer");
                          if (detailClient.openAccount) markAccountReminded(detailClient.openAccount.id, handleUnauthorized).catch(() => {});
                        }
                      },
                    },
                    canManageClients && {
                      key: "edit",
                      label: "Editar",
                      icon: Pencil,
                      reason: null,
                      onClick: fromDetail(() => openEditClient(detailClient)),
                    },
                  ] as ({ key: string; label: string; icon: AppIcon; reason: string | null; onClick: () => void } | false)[])
                    .filter((action) => action !== false)
                    .map(({ key, label, icon: Icon, reason, onClick }) => (
                      <button
                        key={key}
                        type="button"
                        disabled={Boolean(reason)}
                        title={reason ?? label}
                        onClick={onClick}
                        className="flex flex-col items-center gap-1.5 rounded-2xl bg-card px-2 py-3 text-xs font-medium text-primary shadow-soft transition-transform outline-none active:scale-95 focus-visible:ring-2 focus-visible:ring-ring disabled:text-muted-foreground disabled:opacity-60 disabled:active:scale-100"
                      >
                        <Icon className="size-6" weight="fill" />
                        {label}
                      </button>
                    ))}
                </div>

                <FormSection title="Cuenta">
                  {detailClient.openAccount ? (
                    <>
                      <DetailRow label="Debe">
                        <span className="font-semibold text-foreground tabular-nums">
                          {formatCurrency(detailClient.openAccount.balance)}
                        </span>
                      </DetailRow>
                      <DetailRow label="Pago">
                        <span className={TINTS[dueTone(detailClient.openAccount)].text}>
                          {dueLabel(detailClient.openAccount)}
                        </span>
                      </DetailRow>
                    </>
                  ) : (
                    <DetailRow label="Estado">Sin cuenta abierta</DetailRow>
                  )}
                  <DetailRow label="Cliente desde">{formatDate(detailClient.createdAt)}</DetailRow>
                </FormSection>

                <FormSection
                  title="Historial de cuentas"
                  aside={
                    history.length > 0 && (
                      <span className="text-[13px] text-muted-foreground tabular-nums">{history.length}</span>
                    )
                  }
                >
                  {isHistoryLoading ? (
                    <div className="p-4">
                      <Skeleton className="h-10 w-full rounded-xl" />
                    </div>
                  ) : history.length ? (
                    history.map((account) => (
                      <button
                        key={account.id}
                        type="button"
                        className={groupRowClass}
                        onClick={fromDetail(() => setAccountId(account.id))}
                      >
                        <WalletCards className={cn("size-5 shrink-0", TINTS[accountTint(account)].text)} weight="fill" />
                        <span className="min-w-0 flex-1 py-2">
                          <span className="block truncate">
                            {account.status ? ACCOUNT_STATUS_LABELS[account.status] : ""} · {formatCurrency(account.chargedTotal)}
                          </span>
                          <span className="block truncate text-[13px] text-muted-foreground">
                            Abierta el {formatDate(account.openedAt)}
                          </span>
                        </span>
                        <ChevronRight className="size-4 shrink-0 text-muted-foreground/70" weight="bold" />
                      </button>
                    ))
                  ) : (
                    <p className="px-4 py-3 text-sm text-muted-foreground">Aún no tiene cuentas.</p>
                  )}
                </FormSection>

                {canManageClients && (
                  <div className="overflow-hidden rounded-2xl bg-card shadow-soft">
                    <div className="flex min-h-12 items-center gap-3 px-4 text-base">
                      <CheckCircle2 className="size-5 text-muted-foreground" />
                      <span className="flex-1">Cliente activo</span>
                      <IosSwitch
                        id="detailClientActive"
                        label="Cliente activo"
                        checked={detailClient.active !== false}
                        disabled={updatingClientStatusId === detailClient.id}
                        onChange={() => handleClientStatusChange(detailClient)}
                      />
                    </div>
                  </div>
                )}

                {canDeleteClients && (
                  <div className="overflow-hidden rounded-2xl bg-card shadow-soft">
                    <button
                      type="button"
                      className={cn(groupRowClass, "text-ios-red")}
                      onClick={fromDetail(() => {
                        setDeleteError(null);
                        setDeleteTarget(detailClient);
                      })}
                    >
                      <Trash2 className="size-5" />
                      <span className="flex-1">Eliminar cliente</span>
                    </button>
                  </div>
                )}

                {canViewAudit && (
                  <p className="px-4 text-center text-[13px] text-muted-foreground">
                    Agregado por {detailClient.createdByName ?? "Sin responsable"}
                  </p>
                )}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      <Sheet open={showClientForm} onOpenChange={(open) => (open ? setShowClientForm(true) : resetClientForm())}>
        <SheetContent presentation="card">
          <SheetIntro
            icon={editingClient ? undefined : UserPlus}
            initials={editingClient ? getInitials(fullName(editingClient)) : undefined}
            tintClass="bg-ios-blue/12 text-ios-blue"
            title={editingClient ? fullName(editingClient) : "Nuevo cliente"}
            description={editingClient ? "Actualiza sus datos." : "Regístralo para venderle y llevar su cuenta."}
          />
          <form onSubmit={handleClientSubmit} className="grid gap-5 px-4 pb-6">
            <FormSection title="Datos">
              <FormRow label="Nombres" htmlFor="firstName">
                <input
                  id="firstName"
                  className={fieldInputClass}
                  placeholder="Obligatorio"
                  autoComplete="off"
                  value={clientForm.firstName}
                  onChange={(e) => setClientForm({ ...clientForm, firstName: sanitizeTextInput(e.target.value) })}
                  required
                />
              </FormRow>
              <FormRow label="Apellidos" htmlFor="lastName">
                <input
                  id="lastName"
                  className={fieldInputClass}
                  placeholder="Obligatorio"
                  autoComplete="off"
                  value={clientForm.lastName}
                  onChange={(e) => setClientForm({ ...clientForm, lastName: sanitizeTextInput(e.target.value) })}
                  required
                />
              </FormRow>
              <FormRow label="Teléfono" htmlFor="phone">
                <input
                  id="phone"
                  inputMode="numeric"
                  maxLength={9}
                  pattern="[0-9]{9}"
                  title="Ingresa exactamente 9 dígitos"
                  className={cn(fieldInputClass, "tabular-nums")}
                  placeholder="9 dígitos"
                  value={clientForm.phone}
                  onChange={(e) => setClientForm({ ...clientForm, phone: sanitizePhoneInput(e.target.value) })}
                />
              </FormRow>
              <div className="flex min-h-12 items-center gap-3 px-4">
                <span className="flex-1 text-base">Cliente activo</span>
                <IosSwitch
                  id="clientActive"
                  label="Cliente activo"
                  checked={clientForm.active !== false}
                  onChange={(checked) => setClientForm({ ...clientForm, active: checked })}
                />
              </div>
            </FormSection>
            <SheetSubmit error={formError} disabled={isSubmitting}>
              {isSubmitting ? "Guardando..." : editingClient ? "Guardar cambios" : "Crear cliente"}
            </SheetSubmit>
          </form>
        </SheetContent>
      </Sheet>

      <AccountDetailSheet
        accountId={accountId}
        products={products}
        canManage={canManageClients}
        onClose={() => setAccountId(null)}
        onChanged={loadData}
      />

      <OpenAccountSheet
        open={Boolean(openingAccountFor)}
        clients={clients}
        presetClientId={openingAccountFor}
        onClose={() => setOpeningAccountFor(null)}
        onOpened={(account) => {
          setOpeningAccountFor(null);
          loadData();
          setAccountId(account.id);
        }}
      />
    </div>
  );
}

export default Clients;
