"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Badge, Button, Card, Input, Select, Textarea } from "@/components/ui";
import { Bot, Plus, Trash2, Save, ClipboardList } from "lucide-react";

const DEFAULT_PROMPT = `Je suis [ton métier / positionnement]. Je réponds en français, ton chaleureux, direct, sans emojis superflus. Je ne promets rien que je ne puisse tenir. Pour un prospect qualifié, je propose un court appel de découverte ou je pose une question qui avance la conversation. Pour un message vague, je demande poliment plus de contexte. Je ne dis jamais "en tant qu'IA" ni ne me présente comme un bot.`;

const DEFAULT_SIGNALS = `Un client potentiel est quelqu'un qui :
- décrit un problème concret (budget, timing, projet)
- demande explicitement une prestation, un devis, une démo
- vient d'un contexte pro (founder, marketing, ops, etc.)
Exclure : spam crypto, DM de masse, fans, recruteurs hors-cible.`;

type Rule = {
  id?: string;
  accountId: string;
  name: string;
  enabled: boolean;
  matchType: "ALL" | "KEYWORDS" | "AI_CLASSIFY";
  keywords: string[];
  systemPrompt: string;
  clientSignals: string;
  examples?: { question: string; answer: string }[];
  maxRepliesPerDay: number;
  minDelaySec: number;
  maxDelaySec: number;
  replyOnlyOnce: boolean;
};

function emptyRule(accountId: string): Rule {
  return {
    accountId,
    name: "Auto-reply clients",
    enabled: true,
    matchType: "AI_CLASSIFY",
    keywords: [],
    systemPrompt: DEFAULT_PROMPT,
    clientSignals: DEFAULT_SIGNALS,
    examples: [],
    maxRepliesPerDay: 30,
    minDelaySec: 60,
    maxDelaySec: 600,
    replyOnlyOnce: true,
  };
}

export default function RulesPage() {
  const [accounts, setAccounts] = useState<any[]>([]);
  const [accountId, setAccountId] = useState("");
  const [rules, setRules] = useState<Rule[]>([]);
  const [editing, setEditing] = useState<Rule | null>(null);
  const [logs, setLogs] = useState<any[]>([]);
  const [showLogs, setShowLogs] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  async function loadAccounts() {
    const r = await api.accounts();
    setAccounts(r.accounts);
    if (!accountId && r.accounts[0]) setAccountId(r.accounts[0].id);
  }
  async function loadRules() {
    if (!accountId) return;
    const r = await api.rules(accountId);
    setRules(r.rules);
  }

  useEffect(() => {
    loadAccounts();
  }, []);
  useEffect(() => {
    loadRules();
  }, [accountId]);

  async function save() {
    if (!editing) return;
    setErr(null);
    setOk(null);
    try {
      await api.saveRule(editing);
      setEditing(null);
      setOk("Règle sauvegardée.");
      await loadRules();
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  async function remove(id: string) {
    if (!confirm("Supprimer cette règle ?")) return;
    await api.deleteRule(id);
    await loadRules();
  }

  async function openLogs(id: string) {
    setShowLogs(id);
    const r = await api.ruleLogs(id);
    setLogs(r.logs);
  }

  return (
    <div className="p-8 space-y-6 max-w-5xl">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold flex items-center gap-2">
            <Bot className="text-accent" /> Auto-reply
          </h1>
          <p className="text-muted mt-1">
            Définis comment Claude répond automatiquement à tes DMs entrants.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Select
            className="max-w-xs"
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
          >
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.platform} · @{a.handle}
              </option>
            ))}
          </Select>
          <Button
            disabled={!accountId}
            onClick={() => setEditing(emptyRule(accountId))}
          >
            <Plus size={14} className="mr-1" /> Nouvelle règle
          </Button>
        </div>
      </div>

      {ok && <div className="text-emerald-400 text-sm">{ok}</div>}
      {err && <div className="text-red-400 text-sm">{err}</div>}

      <div className="space-y-3">
        {rules.length === 0 && (
          <Card className="text-muted text-sm">
            Aucune règle. Crée-en une pour que Claude réponde à tes DMs clients.
          </Card>
        )}
        {rules.map((r: any) => (
          <Card key={r.id} className="space-y-2">
            <div className="flex items-center gap-2">
              <Badge tone={r.enabled ? "success" : "neutral"}>
                {r.enabled ? "actif" : "désactivé"}
              </Badge>
              <div className="font-semibold">{r.name}</div>
              <Badge tone="info">{r.matchType}</Badge>
              <span className="text-xs text-muted ml-auto">
                {r.repliesSent} réponses envoyées
              </span>
            </div>
            <div className="text-xs text-muted line-clamp-2">{r.systemPrompt}</div>
            <div className="text-xs text-muted flex gap-3">
              <span>Max/jour : {r.maxRepliesPerDay}</span>
              <span>
                Délai : {r.minDelaySec}s – {r.maxDelaySec}s
              </span>
              <span>One-shot : {r.replyOnlyOnce ? "oui" : "non"}</span>
            </div>
            <div className="flex gap-2 pt-1">
              <Button size="sm" variant="secondary" onClick={() => setEditing(r)}>
                Éditer
              </Button>
              <Button size="sm" variant="secondary" onClick={() => openLogs(r.id)}>
                <ClipboardList size={12} className="mr-1" /> Logs
              </Button>
              <Button size="sm" variant="danger" onClick={() => remove(r.id)}>
                <Trash2 size={12} />
              </Button>
            </div>
          </Card>
        ))}
      </div>

      {/* Editor modal */}
      {editing && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-6 z-50">
          <Card className="max-w-3xl w-full max-h-[90vh] overflow-auto space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold">
                {editing.id ? "Éditer la règle" : "Nouvelle règle"}
              </h2>
              <button
                className="text-muted hover:text-text"
                onClick={() => setEditing(null)}
              >
                ✕
              </button>
            </div>
            <div className="grid md:grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-muted mb-1 block">Nom</label>
                <Input
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                />
              </div>
              <div>
                <label className="text-xs text-muted mb-1 block">Déclencheur</label>
                <Select
                  value={editing.matchType}
                  onChange={(e) =>
                    setEditing({ ...editing, matchType: e.target.value as any })
                  }
                >
                  <option value="AI_CLASSIFY">Claude décide (recommandé)</option>
                  <option value="KEYWORDS">Mots-clés</option>
                  <option value="ALL">Tous les DMs</option>
                </Select>
              </div>
            </div>

            {editing.matchType === "KEYWORDS" && (
              <div>
                <label className="text-xs text-muted mb-1 block">
                  Mots-clés (séparés par virgule)
                </label>
                <Input
                  value={editing.keywords.join(", ")}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      keywords: e.target.value
                        .split(",")
                        .map((s) => s.trim())
                        .filter(Boolean),
                    })
                  }
                  placeholder="devis, prestation, collab, projet…"
                />
              </div>
            )}

            <div>
              <label className="text-xs text-muted mb-1 block">
                Persona / instructions de réponse
              </label>
              <Textarea
                rows={6}
                value={editing.systemPrompt}
                onChange={(e) =>
                  setEditing({ ...editing, systemPrompt: e.target.value })
                }
              />
            </div>
            <div>
              <label className="text-xs text-muted mb-1 block">
                Qu'est-ce qu'un "client potentiel" ?
              </label>
              <Textarea
                rows={5}
                value={editing.clientSignals}
                onChange={(e) =>
                  setEditing({ ...editing, clientSignals: e.target.value })
                }
              />
            </div>

            <div className="grid md:grid-cols-4 gap-3">
              <div>
                <label className="text-xs text-muted mb-1 block">Max/jour</label>
                <Input
                  type="number"
                  value={editing.maxRepliesPerDay}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      maxRepliesPerDay: Number(e.target.value),
                    })
                  }
                />
              </div>
              <div>
                <label className="text-xs text-muted mb-1 block">Délai min (s)</label>
                <Input
                  type="number"
                  value={editing.minDelaySec}
                  onChange={(e) =>
                    setEditing({ ...editing, minDelaySec: Number(e.target.value) })
                  }
                />
              </div>
              <div>
                <label className="text-xs text-muted mb-1 block">Délai max (s)</label>
                <Input
                  type="number"
                  value={editing.maxDelaySec}
                  onChange={(e) =>
                    setEditing({ ...editing, maxDelaySec: Number(e.target.value) })
                  }
                />
              </div>
              <div>
                <label className="text-xs text-muted mb-1 block">Répondre</label>
                <Select
                  value={editing.replyOnlyOnce ? "once" : "each"}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      replyOnlyOnce: e.target.value === "once",
                    })
                  }
                >
                  <option value="once">Une fois par conversation</option>
                  <option value="each">À chaque message</option>
                </Select>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <input
                id="enabled"
                type="checkbox"
                checked={editing.enabled}
                onChange={(e) =>
                  setEditing({ ...editing, enabled: e.target.checked })
                }
              />
              <label htmlFor="enabled" className="text-sm">
                Activée
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-border">
              <Button variant="secondary" onClick={() => setEditing(null)}>
                Annuler
              </Button>
              <Button onClick={save}>
                <Save size={14} className="mr-1" /> Enregistrer
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* Logs drawer */}
      {showLogs && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-6 z-50">
          <Card className="max-w-3xl w-full max-h-[80vh] overflow-auto space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold">Logs</h2>
              <button
                className="text-muted hover:text-text"
                onClick={() => setShowLogs(null)}
              >
                ✕
              </button>
            </div>
            {logs.length === 0 && <div className="text-muted text-sm">Aucun log.</div>}
            {logs.map((l) => (
              <div key={l.id} className="border border-border rounded-lg p-3 text-sm">
                <div className="flex items-center gap-2">
                  <Badge
                    tone={
                      l.action === "replied"
                        ? "success"
                        : l.action === "failed"
                        ? "danger"
                        : "neutral"
                    }
                  >
                    {l.action}
                  </Badge>
                  <span className="text-xs text-muted">
                    {new Date(l.createdAt).toLocaleString()}
                  </span>
                </div>
                {l.reason && (
                  <div className="text-xs text-muted mt-1">{l.reason}</div>
                )}
              </div>
            ))}
          </Card>
        </div>
      )}
    </div>
  );
}
