"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { Badge, Button, Card, Input, Select, Textarea } from "@/components/ui";
import { Plus, Trash2, CalendarClock, Send } from "lucide-react";

type Item = { text: string; mediaIds: string[] };

export default function ComposePage() {
  const router = useRouter();
  const [accounts, setAccounts] = useState<any[]>([]);
  const [accountId, setAccountId] = useState("");
  const [kind, setKind] = useState<"SINGLE" | "THREAD" | "REPLY" | "QUOTE">("SINGLE");
  const [items, setItems] = useState<Item[]>([{ text: "", mediaIds: [] }]);
  const [replyToUrl, setReplyToUrl] = useState("");
  const [quoteUrl, setQuoteUrl] = useState("");
  const [scheduledAt, setScheduledAt] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    api.accounts().then((r) => {
      setAccounts(r.accounts);
      if (r.accounts[0]) setAccountId(r.accounts[0].id);
    });
  }, []);

  useEffect(() => {
    if (kind === "SINGLE" || kind === "REPLY" || kind === "QUOTE") {
      setItems((prev) => [prev[0] ?? { text: "", mediaIds: [] }]);
    }
  }, [kind]);

  function updateItem(i: number, patch: Partial<Item>) {
    setItems((prev) => prev.map((it, idx) => (idx === i ? { ...it, ...patch } : it)));
  }

  async function uploadForItem(i: number, files: FileList | null) {
    if (!files || !files.length) return;
    const { assets } = await api.uploadMedia(Array.from(files));
    const ids = assets.map((a: any) => a.id);
    updateItem(i, { mediaIds: [...items[i].mediaIds, ...ids].slice(0, 4) });
  }

  async function submit() {
    setBusy(true);
    setErr(null);
    try {
      const payload: any = {
        accountId,
        kind,
        items: items.map((it) => ({ text: it.text, mediaIds: it.mediaIds })),
      };
      if (kind === "REPLY") payload.replyToUrl = replyToUrl;
      if (kind === "QUOTE") payload.quoteUrl = quoteUrl;
      if (scheduledAt) payload.scheduledAt = new Date(scheduledAt).toISOString();

      await api.createPost(payload);
      router.push("/dashboard/queue");
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const totalChars = useMemo(() => items.reduce((s, i) => s + i.text.length, 0), [items]);
  const canSubmit = accountId && items.every((i) => i.text.trim().length > 0);

  return (
    <div className="p-8 space-y-6 max-w-3xl">
      <h1 className="text-3xl font-bold">Composer</h1>

      {accounts.length === 0 && (
        <Card className="text-sm text-amber-300">
          Aucun compte connecté — ajoute-en un dans{" "}
          <a className="text-accent underline" href="/dashboard/accounts">Comptes</a>.
        </Card>
      )}

      <Card className="space-y-4">
        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <label className="text-sm text-muted mb-1 block">Compte</label>
            <Select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.platform} · @{a.handle}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="text-sm text-muted mb-1 block">Type</label>
            <Select value={kind} onChange={(e) => setKind(e.target.value as any)}>
              <option value="SINGLE">Tweet simple</option>
              <option value="THREAD">Thread</option>
              <option value="REPLY">Reply</option>
              <option value="QUOTE">Quote tweet</option>
            </Select>
          </div>
        </div>

        {kind === "REPLY" && (
          <div>
            <label className="text-sm text-muted mb-1 block">URL du tweet à répondre</label>
            <Input value={replyToUrl} onChange={(e) => setReplyToUrl(e.target.value)} placeholder="https://x.com/…/status/…" />
          </div>
        )}
        {kind === "QUOTE" && (
          <div>
            <label className="text-sm text-muted mb-1 block">URL du tweet à citer</label>
            <Input value={quoteUrl} onChange={(e) => setQuoteUrl(e.target.value)} placeholder="https://x.com/…/status/…" />
          </div>
        )}

        <div className="space-y-3">
          {items.map((it, i) => (
            <div key={i} className="border border-border rounded-lg p-3 space-y-2">
              <div className="flex items-center justify-between">
                <div className="text-xs text-muted">
                  {kind === "THREAD" ? `Tweet ${i + 1} / ${items.length}` : "Tweet"}
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={it.text.length > 280 ? "danger" : "neutral"}>
                    {it.text.length}/280
                  </Badge>
                  {kind === "THREAD" && items.length > 1 && (
                    <button
                      onClick={() =>
                        setItems((prev) => prev.filter((_, idx) => idx !== i))
                      }
                      className="text-muted hover:text-red-400"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              </div>
              <Textarea
                rows={4}
                maxLength={280}
                value={it.text}
                onChange={(e) => updateItem(i, { text: e.target.value })}
                placeholder="Quoi de neuf ?"
              />
              <div className="flex items-center justify-between text-xs">
                <label className="text-muted cursor-pointer hover:text-text">
                  <input
                    type="file"
                    multiple
                    accept="image/*,video/*"
                    className="hidden"
                    onChange={(e) => uploadForItem(i, e.target.files)}
                  />
                  + Ajouter media ({it.mediaIds.length}/4)
                </label>
              </div>
            </div>
          ))}

          {kind === "THREAD" && items.length < 25 && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setItems((p) => [...p, { text: "", mediaIds: [] }])}
            >
              <Plus size={14} className="mr-1" /> Ajouter un tweet
            </Button>
          )}
        </div>

        <div className="flex items-center gap-3 pt-2 border-t border-border">
          <CalendarClock size={16} className="text-muted" />
          <Input
            type="datetime-local"
            className="max-w-xs"
            value={scheduledAt}
            onChange={(e) => setScheduledAt(e.target.value)}
          />
          <span className="text-xs text-muted">
            {scheduledAt ? "Programmé" : "Publier maintenant"}
          </span>
          <span className="ml-auto text-xs text-muted">{totalChars} caractères au total</span>
        </div>

        {err && <div className="text-red-400 text-sm">{err}</div>}

        <div className="flex justify-end">
          <Button disabled={!canSubmit || busy} onClick={submit}>
            <Send size={14} className="mr-1" />
            {busy ? "Envoi…" : scheduledAt ? "Programmer" : "Publier"}
          </Button>
        </div>
      </Card>
    </div>
  );
}
