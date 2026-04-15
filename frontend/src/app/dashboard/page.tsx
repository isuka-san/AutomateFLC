"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Badge, Card } from "@/components/ui";

export default function OverviewPage() {
  const [stats, setStats] = useState<{ total: number; scheduled: number; posted: number; failed: number; accounts: number } | null>(null);

  useEffect(() => {
    async function load() {
      const [{ posts }, { accounts }] = await Promise.all([api.posts(), api.accounts()]);
      setStats({
        total: posts.length,
        scheduled: posts.filter((p: any) => p.status === "SCHEDULED").length,
        posted: posts.filter((p: any) => p.status === "POSTED").length,
        failed: posts.filter((p: any) => p.status === "FAILED").length,
        accounts: accounts.length,
      });
    }
    load();
  }, []);

  return (
    <div className="p-8 space-y-6 max-w-5xl">
      <div>
        <h1 className="text-3xl font-bold">Overview</h1>
        <p className="text-muted mt-1">Ton centre de contrôle.</p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <Card>
          <div className="text-xs text-muted">Comptes connectés</div>
          <div className="text-3xl font-bold mt-1">{stats?.accounts ?? "—"}</div>
        </Card>
        <Card>
          <div className="text-xs text-muted">Total posts</div>
          <div className="text-3xl font-bold mt-1">{stats?.total ?? "—"}</div>
        </Card>
        <Card>
          <div className="text-xs text-muted">Programmés</div>
          <div className="text-3xl font-bold mt-1 text-sky-400">{stats?.scheduled ?? "—"}</div>
        </Card>
        <Card>
          <div className="text-xs text-muted">Publiés</div>
          <div className="text-3xl font-bold mt-1 text-emerald-400">{stats?.posted ?? "—"}</div>
        </Card>
        <Card>
          <div className="text-xs text-muted">Échecs</div>
          <div className="text-3xl font-bold mt-1 text-red-400">{stats?.failed ?? "—"}</div>
        </Card>
      </div>

      <Card className="space-y-3">
        <h2 className="font-semibold">Premiers pas</h2>
        <ol className="list-decimal pl-5 space-y-2 text-sm text-muted">
          <li>Connecte un compte X dans <Badge tone="info">Comptes</Badge></li>
          <li>Écris ou génère du contenu dans <Badge tone="info">Composer</Badge> ou <Badge tone="info">Générateur IA</Badge></li>
          <li>Planifie et laisse le worker poster automatiquement</li>
        </ol>
      </Card>
    </div>
  );
}
