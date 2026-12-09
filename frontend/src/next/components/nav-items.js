import { BarChart3, Boxes, CreditCard, Home, Package, Receipt, ShieldCheck, Users, WalletCards } from "@/next/components/icons";

/** Sections of the app, shared by the floating side menu, the bottom bar and the header. */
export const NAV_ITEMS = [
  { id: "dashboard", icon: Home, label: "Inicio" },
  { id: "products", icon: Package, label: "Productos" },
  { id: "accounts", icon: CreditCard, label: "Cuentas" },
  { id: "clients", icon: Users, label: "Clientes" },
  // Acceso (validación) y modo kiosco: ocultos en la tienda; el código se conserva en App.jsx.
  { id: "inventory", icon: Boxes, label: "Inventario" },
  { id: "movements", icon: Receipt, label: "Movimientos" },
  { id: "cash", icon: WalletCards, label: "Caja" },
  { id: "reports", icon: BarChart3, label: "Reportes", roles: ["SUDO", "OWNER"] },
  { id: "users", icon: ShieldCheck, label: "Usuarios", roles: ["SUDO", "OWNER", "ADMIN"] },
];
