"use client";

import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { api, setToken } from "@/lib/api";
import { cn } from "@/lib/cn";
import {
  LayoutDashboard,
  PenSquare,
  CalendarClock,
  Users,
  Sparkles,
  LogOut,
  MessageCircle,
  Bot,
} from "lucide-react";

const NAV = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/dashboard/compose", label: "Composer", icon: PenSquare },
  { href: "/dashboard/queue", label: "File d'attente", icon: CalendarClock },
  { href: "/dashboard/ai", label: "Générateur IA", icon: Sparkles },
  { href: "/dashboard/dm", label: "Messages (DM)", icon: MessageCircle },
  { href: "/dashboard/rules", label: "Auto-reply", icon: Bot },
  { href: "/dashboard/accounts", label: "Comptes", icon: Users },
];

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<any>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    api
      .me()
      .then((r) => {
        if (!r.user) {
          router.replace("/login");
          return;
        }
        setUser(r.user);
      })
      .catch(() => router.replace("/login"))
      .finally(() => setChecking(false));
  }, [router]);

  function logout() {
    setToken(null);
    router.push("/login");
  }

  if (checking) {
    return <div className="min-h-screen flex items-center justify-center text-muted">Chargement…</div>;
  }

  return (
    <div className="min-h-screen flex">
      <aside className="w-64 border-r border-border bg-panel/50 flex flex-col">
        <div className="px-5 py-5 border-b border-border">
          <div className="font-bold text-lg">AutomateFLC</div>
          <div className="text-xs text-muted mt-1 truncate">{user?.email}</div>
        </div>
        <nav className="flex-1 p-3 space-y-1">
          {NAV.map(({ href, label, icon: Icon }) => {
            const active = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                className={cn(
                  "flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors",
                  active ? "bg-accent text-white" : "text-text hover:bg-[#1a1f26]"
                )}
              >
                <Icon size={16} />
                {label}
              </Link>
            );
          })}
        </nav>
        <div className="p-3 border-t border-border">
          <button
            onClick={logout}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-muted hover:bg-[#1a1f26]"
          >
            <LogOut size={16} />
            Déconnexion
          </button>
        </div>
      </aside>
      <main className="flex-1 overflow-auto">{children}</main>
    </div>
  );
}
