"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Badge, Button, Card, Select } from "@/components/ui";
import { X, ExternalLink } from "lucide-react";

const STATUS_TONE: Record<string, "success" | "warn" | "danger" | "info" | "neutral"> = {
  POSTED: "success",
  SCHEDULED: "info",
  PROCESSING: "warn",
  FAILED: "danger",
  DRAFT: "neutral",
  CANCELED: "neutral",
};

export default function QueuePage() {
  const [posts, setPosts] = useState<any[]>([]);
  const [status, setStatus] = useState("");

  async function load() {
    const { posts } = await api.posts(status || undefined);
    setPosts(posts);
  }
  useEffect(() => {
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [status]);

  async function cancel(id: string) {
    if (!confirm("Annuler ce post ?")) return;
    await api.cancelPost(id);
    load();
  }

  return (
    <div className="p-8 space-y-6 max-w-4xl">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold">File d'attente</h1>
        <Select className="max-w-[200px]" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Tous</option>
          <option value="SCHEDULED">Programmés</option>
          <option value="PROCESSING">En cours</option>
          <option value="POSTED">Publiés</option>
          <option value="FAILED">Échecs</option>
          <option value="CANCELED">Annulés</option>
        </Select>
      </div>

      <div className="space-y-3">
        {posts.length === 0 && (
          <Card className="text-muted text-sm">Aucun post.</Card>
        )}
        {posts.map((p) => (
          <Card key={p.id} className="space-y-2">
            <div className="flex items-center gap-2">
              <Badge tone={STATUS_TONE[p.status] ?? "neutral"}>{p.status}</Badge>
              <Badge tone="neutral">{p.kind}</Badge>
              <span className="text-xs text-muted">
                {p.account?.platform} · @{p.account?.handle}
              </span>
              {p.scheduledAt && p.status === "SCHEDULED" && (
                <span className="text-xs text-muted ml-auto">
                  → {new Date(p.scheduledAt).toLocaleString()}
                </span>
              )}
              {p.postedAt && (
                <span className="text-xs text-muted ml-auto">
                  Publié le {new Date(p.postedAt).toLocaleString()}
                </span>
              )}
            </div>
            <div className="space-y-1 pl-1">
              {p.items.map((it: any) => (
                <div key={it.id} className="text-sm">
                  <span className="text-muted mr-2">#{it.order + 1}</span>
                  {it.text}
                </div>
              ))}
            </div>
            {p.lastError && (
              <div className="text-xs text-red-400">Erreur : {p.lastError}</div>
            )}
            <div className="flex gap-2 pt-1">
              {p.externalUrl && (
                <a href={p.externalUrl} target="_blank" rel="noreferrer">
                  <Button size="sm" variant="secondary">
                    <ExternalLink size={12} className="mr-1" /> Voir
                  </Button>
                </a>
              )}
              {(p.status === "SCHEDULED" || p.status === "PROCESSING") && (
                <Button size="sm" variant="danger" onClick={() => cancel(p.id)}>
                  <X size={12} className="mr-1" /> Annuler
                </Button>
              )}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
