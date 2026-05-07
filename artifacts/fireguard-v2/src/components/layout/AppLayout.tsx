import { Link, useLocation } from "wouter";
import { motion } from "framer-motion";
import {
  LayoutDashboard, Users, Shield, ClipboardList,
  CalendarClock, Building2, LogOut, Flame, Menu, X,
  QrCode, FileText, FileSpreadsheet, Route, Receipt, ScanLine, Package,
  BarChart3, BookOpen, Wrench, Tag,
} from "lucide-react";
import { useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";
import { ThemeToggle } from "@/components/ThemeToggle";

const navItems = [
  { href: "/dashboard",       label: "Dashboard",      icon: LayoutDashboard },
  { href: "/bi",              label: "Business Intel.",icon: BarChart3 },
  { href: "/clienti",         label: "Clienti",        icon: Users },
  { href: "/presidi",         label: "Presidi",        icon: Shield },
  { href: "/registro",        label: "Registro Antincendio", icon: Wrench },
  { href: "/scadenzario",     label: "Scadenzario",    icon: CalendarClock },
  { href: "/giro-tecnico",    label: "Giro tecnico",   icon: Route },
  { href: "/preventivi",      label: "Preventivi",     icon: Receipt },
  { href: "/ricambi",         label: "Listino ricambi", icon: Package },
  { href: "/scanner",         label: "Scanner QR",     icon: ScanLine },
  { href: "/qrcode",          label: "QR Code",        icon: QrCode },
  { href: "/schede-bianche",  label: "Schede bianche", icon: FileText },
  { href: "/import-excel",    label: "Import Excel",   icon: FileSpreadsheet },
  { href: "/la-mia-ditta",    label: "La mia ditta",   icon: Building2 },
  { href: "/targhette",       label: "Targhette",      icon: Tag },
  { href: "/manuale",         label: "Manuale d'uso",  icon: BookOpen },
];

export function AppLayout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const { logout, user } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="flex h-screen bg-background overflow-hidden">
      <aside className={cn(
        "fixed inset-y-0 left-0 z-50 flex flex-col w-64 bg-sidebar text-sidebar-foreground transition-transform duration-200 md:relative md:translate-x-0",
        mobileOpen ? "translate-x-0" : "-translate-x-full"
      )}>
        <div className="flex items-center gap-3 px-6 py-5 border-b border-sidebar-border">
          <div className="flex items-center justify-center w-9 h-9 rounded-lg bg-sidebar-primary text-sidebar-primary-foreground font-bold text-sm">
            3E
          </div>
          <div>
            <p className="font-semibold text-sm leading-none">3E</p>
            <p className="text-xs text-sidebar-foreground/60 mt-0.5">Antincendio</p>
          </div>
          <button className="ml-auto md:hidden p-2 -mr-2" onClick={() => setMobileOpen(false)} data-testid="button-close-sidebar">
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto">
          {navItems.map(({ href, label, icon: Icon }) => {
            const isActive = location === href || location.startsWith(href + "/");
            return (
              <Link key={href} href={href}>
                <div data-testid={`nav-${href.replace("/", "")}`}
                  className={cn(
                    "flex items-center gap-3 px-3 py-3 md:py-2.5 rounded-md text-sm font-medium transition-colors cursor-pointer",
                    isActive ? "bg-sidebar-primary text-sidebar-primary-foreground" : "text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent"
                  )}
                  onClick={() => setMobileOpen(false)}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  {label}
                </div>
              </Link>
            );
          })}
        </nav>

        <div className="px-3 py-4 border-t border-sidebar-border space-y-1">
          <div className="px-3 py-2">
            <p className="text-xs font-medium truncate">{user?.nome}</p>
            <p className="text-xs text-sidebar-foreground/50 truncate">{user?.email}</p>
          </div>
          <ThemeToggle />
          <button
            data-testid="button-logout"
            onClick={logout}
            className="flex w-full items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent transition-colors"
          >
            <LogOut className="w-4 h-4 shrink-0" />Esci
          </button>
        </div>
      </aside>

      {mobileOpen && <div className="fixed inset-0 z-40 bg-black/50 md:hidden" onClick={() => setMobileOpen(false)} />}

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <header className="flex items-center gap-3 px-4 py-3 border-b border-border md:hidden">
          <button data-testid="button-open-sidebar" onClick={() => setMobileOpen(true)} className="p-2 -ml-2 rounded-md hover:bg-accent">
            <Menu className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2">
            <Flame className="w-4 h-4 text-destructive" />
            <span className="font-semibold text-sm">3E Antincendio</span>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto">
          <motion.div key={location} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18, ease: "easeOut" }} className="h-full">
            {children}
          </motion.div>
        </main>
      </div>
    </div>
  );
}
