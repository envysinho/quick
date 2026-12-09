import { useEffect, useRef, useState } from "react";
import type { PageId, PendingAction } from "@/next/components/nav-items";
import type { ClientResponse, ProductResponse } from "@/types/api";
import { isManagerRole, isOwnerRole } from "@/lib/roles";
import AppHeader from "@/next/components/AppHeader";
import BottomNav from "@/next/components/BottomNav";
import SideRail from "@/next/components/SideRail";
import SupportSheet from "@/next/components/SupportSheet";
import { showToast, ToastHost } from "@/next/components/Toast";
import { TooltipProvider } from "@/next/components/ui/tooltip";
import { useAuth } from "@/contexts/AuthContext";
import { useAccent } from "@/next/hooks/useAccent";
import { useMotionPreference } from "@/next/hooks/useMotion";
import { useSupportUnread } from "@/next/hooks/useSupport";
import { useTheme } from "@/next/hooks/useTheme";
import Dashboard from "@/next/pages/Dashboard";
import CashRegister from "@/next/pages/CashRegister";
import Accounts from "@/next/pages/Accounts";
import Clients from "@/next/pages/Clients";
import Inventory from "@/next/pages/Inventory";
import Movements from "@/next/pages/Movements";
import Products from "@/next/pages/Products";
import Profile from "@/next/pages/Profile";
import Reports from "@/next/pages/Reports";
import Users from "@/next/pages/Users";
import { listClients, listProducts } from "@/lib/api";
import { fullName } from "@/lib/constants";
import { normalizeSearch } from "@/lib/search";

const PAGE_META: Record<PageId, { title: string }> = {
  dashboard: {
    title: "Dashboard",
  },
  clients: {
    title: "Clientes",
  },
  accounts: {
    title: "Cuentas",
  },
  products: {
    title: "Productos",
  },
  movements: {
    title: "Movimientos",
  },
  inventory: {
    title: "Inventario",
  },
  cash: {
    title: "Caja",
  },
  reports: {
    title: "Reportes",
  },
  users: {
    title: "Usuarios",
  },
  profile: {
    title: "Perfil",
  },
};

const MIN_SEARCH_LENGTH = 3;

function matchesSearch(values: unknown[], normalizedSearch: string) {
  return values
    .filter((value): value is string | number => value !== null && value !== undefined)
    .some((value) => normalizeSearch(value).includes(normalizedSearch));
}

function AppContent() {
  const [currentPage, setCurrentPage] = useState<PageId>("dashboard");
  const [searchQuery, setSearchQuery] = useState("");
  // Set by the "+" menu ("sale" | "newClient" | "newProduct" | "newAccount"); the target
  // page opens its form and clears it.
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const clearPendingAction = () => setPendingAction(null);

  const handleCreate = (action: PendingAction) => {
    if (action === "sale") {
      setCurrentPage("dashboard");
      setPendingAction("sale");
    } else if (action === "newClient") {
      setCurrentPage("clients");
      setPendingAction("newClient");
    } else if (action === "newProduct") {
      setCurrentPage("products");
      setPendingAction("newProduct");
    } else if (action === "newAccount") {
      setCurrentPage("accounts");
      setPendingAction("newAccount");
    }
  };
  const searchCacheRef = useRef<{ clients: ClientResponse[] | null; products: ProductResponse[] | null }>({ clients: null, products: null });
  const { isDark, toggleTheme } = useTheme();
  useAccent();
  useMotionPreference();
  const {
    isAuthenticated,
    user,
    impersonator,
    isImpersonating,
    logout,
    stopImpersonation,
  } = useAuth();

  const handleSearchChange = (value: string) => {
    setSearchQuery(value);
  };

  const activeSearchQuery =
    searchQuery.trim().length >= MIN_SEARCH_LENGTH ? searchQuery : "";

  // Support chat: badge in the profile menu + the sheet. Not while acting as someone else
  // (the server refuses it).
  const [supportOpen, setSupportOpen] = useState(false);
  const supportOpenRef = useRef(false);
  supportOpenRef.current = supportOpen;
  const isImpersonatingRef = useRef(false);
  isImpersonatingRef.current = isImpersonating;
  const supportPossible = isAuthenticated;
  const support = useSupportUnread({
    enabled: supportPossible,
    userKey: user?.id,
    onIncrease: ({ agent }) => {
      if (supportOpenRef.current || isImpersonatingRef.current) return;
      showToast(agent ? "Nuevo mensaje de tu equipo" : "Soporte te respondió");
    },
  });
  // While acting as someone else ("Entrar como") the chat works as that person, but only for the
  // support account (the server says so with `proxy`); for any other sudo it stays hidden.
  const supportEnabled = supportPossible && (!isImpersonating || support.proxy);

  useEffect(() => {
    const normalizedSearch = normalizeSearch(activeSearchQuery.trim());

    if (!normalizedSearch || !isAuthenticated) {
      return undefined;
    }

    let isCanceled = false;

    async function routeSearch() {
      try {
        const cache = searchCacheRef.current;
        const [clientsData, productsData] = await Promise.all([
          cache.clients ?? listClients(logout),
          cache.products ?? listProducts(logout),
        ]);

        cache.clients = clientsData;
        cache.products = productsData;

        if (isCanceled) {
          return;
        }

        const hasClientMatch = clientsData.some((client) =>
          matchesSearch(
            [
              fullName(client),
              client.firstName,
              client.lastName,
              client.phone,
              client.documentId,
            ],
            normalizedSearch
          )
        );
        const hasProductMatch = productsData.some((product) =>
          matchesSearch(
            [product.name, product.description, product.price, product.stock],
            normalizedSearch
          )
        );

        setCurrentPage((page) => {
          if (hasProductMatch && !hasClientMatch) {
            return "products";
          }

          if (hasClientMatch && !hasProductMatch) {
            return "clients";
          }

          if (page === "clients" || page === "products") {
            return page;
          }

          return "clients";
        });
      } catch {
        // Auth failures are handled by apiFetch; keep the current page for other errors.
      }
    }

    routeSearch();

    return () => {
      isCanceled = true;
    };
  }, [activeSearchQuery, isAuthenticated, logout]);

  const renderPage = () => {
    switch (currentPage) {
      case "clients":
        return (
          <Clients
            key="clients"
            searchQuery={activeSearchQuery}
            pendingAction={pendingAction}
            onActionHandled={clearPendingAction}
          />
        );
      case "accounts":
        return <Accounts pendingAction={pendingAction} onActionHandled={clearPendingAction} />;
      case "products":
        return (
          <Products
            searchQuery={activeSearchQuery}
            pendingAction={pendingAction}
            onActionHandled={clearPendingAction}
          />
        );
      case "movements":
        return <Movements />;
      case "inventory":
        return <Inventory />;
      case "cash":
        return <CashRegister />;
      case "reports":
        return isOwnerRole(user?.role) ? <Reports /> : <Dashboard onNavigate={setCurrentPage} />;
      case "users":
        return isManagerRole(user?.role) ? <Users canSeePresence={support.agent} canImpersonate={support.agent} /> : <Dashboard onNavigate={setCurrentPage} />;
      case "profile":
        return <Profile isDark={isDark} onToggleTheme={toggleTheme} />;
      case "dashboard":
      default:
        return (
          <Dashboard
            onNavigate={setCurrentPage}
            pendingAction={pendingAction}
            onActionHandled={clearPendingAction}
          />
        );
    }
  };

  // Login is rendered by the root (src/Root.tsx); this tree only mounts once authenticated.
  if (!isAuthenticated) {
    return null;
  }

  const currentPageMeta = PAGE_META[currentPage] ?? PAGE_META.dashboard;
  const isHome = currentPage === "dashboard";
  const headerTitle = isHome
    ? "Inicio"
    : currentPageMeta.title;

  return (
    <TooltipProvider>
      <ToastHost />
      <div className="flex min-h-svh flex-col bg-background">
        <main className="flex min-w-0 flex-1 flex-col">
          <AppHeader
            title={headerTitle}
            isDark={isDark}
            onToggleTheme={toggleTheme}
            showSearch
            searchValue={searchQuery}
            onSearchChange={handleSearchChange}
            user={user}
            impersonator={impersonator}
            isImpersonating={isImpersonating}
            onLogout={logout}
            onStopImpersonation={stopImpersonation}
            currentPage={currentPage}
            onNavigate={setCurrentPage}
            support={supportEnabled ? { unread: support.unread, onOpen: () => setSupportOpen(true) } : undefined}
          />
          <div className="mx-auto flex w-full min-w-0 max-w-[1400px] flex-1 flex-col gap-4 overflow-x-clip px-4 pt-2 pb-24 sm:gap-5 sm:px-6 sm:pb-32 lg:px-8 lg:pb-8">
            {renderPage()}
          </div>
        </main>
        <BottomNav
          currentPage={currentPage}
          onNavigate={setCurrentPage}
          onCreate={handleCreate}
        />
        <SideRail currentPage={currentPage} onNavigate={setCurrentPage} onCreate={handleCreate} />
        {supportEnabled && (
          <SupportSheet
            open={supportOpen}
            onOpenChange={setSupportOpen}
            agent={support.agent}
            onRead={support.refresh}
          />
        )}
      </div>
    </TooltipProvider>
  );
}

// AuthProvider lives in the root so it survives switching between interfaces.
export default AppContent;
