import {
  CalendarDays,
  Building2,
  ClipboardList,
  HardHat,
  Home,
  Inbox,
  Link2,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { AppRole } from "@/lib/database.types";

export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  roles: AppRole[];
};

const everyone: AppRole[] = ["admin", "office", "field"];
const staff: AppRole[] = ["admin", "office"];

export const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Home", icon: Home, roles: everyone },
  { href: "/jobs", label: "Service Calls", icon: ClipboardList, roles: staff },
  { href: "/opportunities", label: "Opportunities", icon: Inbox, roles: staff },
  { href: "/projects", label: "Projects", icon: HardHat, roles: everyone },
  { href: "/calendar", label: "Calendar", icon: CalendarDays, roles: everyone },
  { href: "/customers", label: "Customers", icon: Building2, roles: staff },
  { href: "/admin/users", label: "Users", icon: Users, roles: ["admin"] },
  { href: "/admin/quickbooks", label: "QuickBooks", icon: Link2, roles: ["admin"] },
];

export function navItemsFor(role: AppRole): NavItem[] {
  return NAV_ITEMS.filter((item) => item.roles.includes(role)).map((item) =>
    // Field users' home is their own job list.
    item.href === "/" && role === "field" ? { ...item, label: "My Jobs" } : item,
  );
}
