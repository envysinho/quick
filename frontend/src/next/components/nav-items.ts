import { BarChart3, Boxes, CreditCard, Home, Package, Receipt, ShieldCheck, Users, WalletCards, type AppIcon } from "@/next/components/icons";

export type PageId =
  | "dashboard" | "clients" | "accounts" | "products" | "movements"
  | "inventory" | "cash" | "reports" | "users" | "profile";

/** Set by the "+" menu; the target page opens its form and clears it. */
export type PendingAction = "sale" | "newClient" | "newProduct" | "newAccount";

/** Sections of the app, shared by the floating side menu, the bottom bar and the header. */
export type NavItem = {
  id: PageId;
  icon: AppIcon;
  label: string;
  /** Roles allowed to see the section; everyone when omitted. */
  roles?: readonly string[];
};

export const NAV_ITEMS: NavItem[] = [
  { id: "dashboard", icon: Home, label: "Inicio" },
  { id: "products", icon: Package, label: "Productos" },
  { id: "accounts", icon: CreditCard, label: "Cuentas" },
  { id: "clients", icon: Users, label: "Clientes" },
  { id: "inventory", icon: Boxes, label: "Inventario" },
  { id: "movements", icon: Receipt, label: "Movimientos" },
  { id: "cash", icon: WalletCards, label: "Caja" },
  { id: "reports", icon: BarChart3, label: "Reportes", roles: ["SUDO", "OWNER"] },
  { id: "users", icon: ShieldCheck, label: "Usuarios", roles: ["SUDO", "OWNER", "ADMIN"] },
];
