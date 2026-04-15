"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Badge, Button, Card, Select, Textarea } from "@/components/ui";
import { RefreshCcw, Trash2 } from "lucide-react";

export default function AccountsPage() {
  const [accounts, setAccounts] = useState<any[]>([]);
  const [platform, setPlatform] = useState("TWITTER");
  const [sessionJson, setSessionJson] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function load() {
    const { accounts } = await api.accounts();
    setAccounts(accounts);
  }
  useEffect(() => {
    load();
  }, []);

  async function connect() {
    setBusy(true);
    setErr(null);
    setMsg(null);
    try {
      const parsed = JSON.parse(sessionJson);
      await api.connectAccount(platform, parsed);
      setSessionJson("");
      setMsg("Compte connecté avec succès.");
      await load();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function verify(id: string) {
    try {
      const r = await api.verifyAccount(id);
      setMsg(r.ok ? `OK (@${r.handle ?? "?"})` : `NOK: ${r.reason}`);
      await load();
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  async function remove(id: string) {
    if (!confirm("Supprimer ce compte ?")) return;
    await api.deleteAccount(id);
    await load();
  }

  return (
    <div className="p-8 space-y-6 max-w-4xl">
      <div>
        <h1 className="text-3xl font-bold">Comptes connectés</h1>
        <p className="text-muted mt-1">
          Connecte tes comptes de réseaux sociaux. Pour X, colle l'export JSON de
          tes cookies (extension Cookie Editor, domaine x.com, déjà connecté).
        </p>
      </div>

      <Card className="space-y-4">
        <h2 className="font-semibold">Ajouter un compte</h2>
        <div className="grid md:grid-cols-[160px_1fr] gap-3">
          <Select value={platform} onChange={(e) => setPlatform(e.target.value)}>
            <option value="TWITTER">Twitter / X</option>
            <option value="YOUTUBE" disabled>
              YouTube (bientôt)
            </option>
            <option value="INSTAGRAM" disabled>
              Instagram (bientôt)
            </option>
            <option value="TIKTOK" disabled>
              TikTok (bientôt)
            </option>
          </Select>
          <Textarea
            rows={10}
            placeholder='Colle ici ton JSON de cookies (array) ou un Playwright storageState {"cookies":[...], "origins":[]}'
            value={sessionJson}
            onChange={(e) => setSessionJson(e.target.value)}
          />
        </div>
        {err && <div className="text-red-400 text-sm">{err}</div>}
        {msg && <div className="text-emerald-400 text-sm">{msg}</div>}
        <div className="flex justify-end">
          <Button onClick={connect} disabled={busy || !sessionJson.trim()}>
            {busy ? "Vérification…" : "Connecter"}
          </Button>
        </div>
      </Card>

      <div className="space-y-3">
        {accounts.length === 0 && (
          <div className="text-muted text-sm">Aucun compte connecté pour le moment.</div>
        )}
        {accounts.map((a) => (
          <Card key={a.id} className="flex items-center justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Badge tone="info">{a.platform}</Badge>
                <div className="font-medium">@{a.handle}</div>
                <Badge
                  tone={a.status === "ACTIVE" ? "success" : a.status === "NEEDS_REAUTH" ? "danger" : "neutral"}
                >
                  {a.status}
                </Badge>
              </div>
              {a.lastError && (
                <div className="text-xs text-red-400">{a.lastError}</div>
              )}
              {a.lastCheckAt && (
                <div className="text-xs text-muted">
                  Dernière vérif : {new Date(a.lastCheckAt).toLocaleString()}
                </div>
              )}
            </div>
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" onClick={() => verify(a.id)}>
                <RefreshCcw size={14} className="mr-1" /> Vérifier
              </Button>
              <Button variant="danger" size="sm" onClick={() => remove(a.id)}>
                <Trash2 size={14} />
              </Button>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
