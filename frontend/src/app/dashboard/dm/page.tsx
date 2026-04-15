"use client";

import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { Badge, Button, Card, Input, Select, Textarea } from "@/components/ui";
import { Send, Radio, RadioTower, RefreshCw } from "lucide-react";
import { cn } from "@/lib/cn";

export default function DmPage() {
  const [accounts, setAccounts] = useState<any[]>([]);
  const [accountId, setAccountId] = useState("");
  const [conversations, setConversations] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [convo, setConvo] = useState<any | null>(null);

  // Compose new DM
  const [toHandle, setToHandle] = useState("");
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const activeAccount = useMemo(
    () => accounts.find((a) => a.id === accountId),
    [accounts, accountId]
  );

  async function loadAccounts() {
    const r = await api.accounts();
    setAccounts(r.accounts);
    if (!accountId && r.accounts[0]) setAccountId(r.accounts[0].id);
  }
  async function loadConvos() {
    const r = await api.conversations(accountId || undefined);
    setConversations(r.conversations);
  }
  async function loadConvo(id: string) {
    const r = await api.conversation(id);
    setConvo(r.conversation);
  }

  useEffect(() => {
    loadAccounts();
  }, []);
  useEffect(() => {
    if (accountId) {
      loadConvos();
      const t = setInterval(loadConvos, 8000);
      return () => clearInterval(t);
    }
  }, [accountId]);
  useEffect(() => {
    if (selectedId) loadConvo(selectedId);
  }, [selectedId]);

  async function sendNew() {
    setSending(true);
    setErr(null);
    setOk(null);
    try {
      const payload: any = {
        accountId,
        toHandle: toHandle.replace(/^@/, ""),
        text,
      };
      await api.sendDm(payload);
      setText("");
      setToHandle("");
      setOk("Message mis en file d'envoi.");
      await loadConvos();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setSending(false);
    }
  }

  async function replyInConvo() {
    if (!convo) return;
    setSending(true);
    setErr(null);
    try {
      await api.sendDm({
        accountId: convo.accountId,
        toHandle: convo.peerHandle,
        text,
      });
      setText("");
      await loadConvo(convo.id);
      await loadConvos();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setSending(false);
    }
  }

  async function togglePolling() {
    if (!activeAccount) return;
    await api.togglePolling(activeAccount.id, !activeAccount.inboxPollEnabled);
    await loadAccounts();
  }

  return (
    <div className="h-screen flex flex-col">
      <div className="px-8 pt-6 pb-3 border-b border-border flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Messages directs</h1>
          <p className="text-xs text-muted">
            Envoie des DM, consulte tes conversations et active l'auto-reply client.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Select
            className="max-w-xs"
            value={accountId}
            onChange={(e) => {
              setAccountId(e.target.value);
              setSelectedId(null);
              setConvo(null);
            }}
          >
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.platform} · @{a.handle}
              </option>
            ))}
          </Select>
          <Button variant="secondary" size="sm" onClick={loadConvos}>
            <RefreshCw size={14} />
          </Button>
          <Button
            size="sm"
            variant={activeAccount?.inboxPollEnabled ? "primary" : "secondary"}
            onClick={togglePolling}
          >
            {activeAccount?.inboxPollEnabled ? (
              <>
                <RadioTower size={14} className="mr-1" /> Polling ON
              </>
            ) : (
              <>
                <Radio size={14} className="mr-1" /> Polling OFF
              </>
            )}
          </Button>
        </div>
      </div>

      <div className="flex-1 grid grid-cols-[320px_1fr_380px] overflow-hidden">
        {/* Conversations list */}
        <aside className="border-r border-border overflow-auto">
          {conversations.length === 0 && (
            <div className="p-4 text-sm text-muted">Aucune conversation.</div>
          )}
          {conversations.map((c) => (
            <button
              key={c.id}
              onClick={() => setSelectedId(c.id)}
              className={cn(
                "w-full text-left px-4 py-3 border-b border-border hover:bg-[#1a1f26] transition-colors",
                selectedId === c.id && "bg-[#1a1f26]"
              )}
            >
              <div className="flex items-center gap-2">
                <div className="font-medium truncate">@{c.peerHandle}</div>
                {c.isPotentialClient && (
                  <Badge tone="success">client</Badge>
                )}
              </div>
              <div className="text-xs text-muted truncate">
                {c.messages?.[0]?.text ?? "…"}
              </div>
              {c.lastMessageAt && (
                <div className="text-[10px] text-muted mt-1">
                  {new Date(c.lastMessageAt).toLocaleString()}
                </div>
              )}
            </button>
          ))}
        </aside>

        {/* Thread */}
        <section className="overflow-auto bg-[#0b0d10] p-6">
          {!convo ? (
            <div className="text-muted text-sm">Sélectionne une conversation ou envoie-en une nouvelle à droite.</div>
          ) : (
            <div className="space-y-3 max-w-2xl mx-auto">
              <div className="flex items-center gap-2 pb-3 border-b border-border">
                <div className="font-semibold">@{convo.peerHandle}</div>
                {convo.isPotentialClient && <Badge tone="success">client potentiel</Badge>}
                {convo.tags?.map((t: string) => (
                  <Badge key={t} tone="info">{t}</Badge>
                ))}
              </div>

              {convo.messages.map((m: any) => (
                <div
                  key={m.id}
                  className={cn(
                    "flex",
                    m.direction === "OUTBOUND" ? "justify-end" : "justify-start"
                  )}
                >
                  <div
                    className={cn(
                      "max-w-[75%] rounded-2xl px-4 py-2 text-sm whitespace-pre-wrap",
                      m.direction === "OUTBOUND"
                        ? "bg-accent text-white"
                        : "bg-panel border border-border"
                    )}
                  >
                    {m.text}
                    <div className="text-[10px] opacity-60 mt-1">
                      {m.direction === "OUTBOUND" ? m.status : "reçu"}
                      {" · "}
                      {new Date(m.receivedAt ?? m.postedAt ?? m.createdAt).toLocaleString()}
                    </div>
                  </div>
                </div>
              ))}

              <div className="pt-3 border-t border-border space-y-2">
                <Textarea
                  rows={3}
                  placeholder={`Répondre à @${convo.peerHandle}…`}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                />
                <div className="flex justify-end">
                  <Button disabled={!text.trim() || sending} onClick={replyInConvo}>
                    <Send size={14} className="mr-1" />
                    {sending ? "…" : "Envoyer"}
                  </Button>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Compose new DM */}
        <aside className="border-l border-border p-5 space-y-4 overflow-auto">
          <div>
            <h2 className="font-semibold">Nouveau DM</h2>
            <p className="text-xs text-muted mt-1">
              Envoie un message à la personne de ton choix.
            </p>
          </div>
          <div>
            <label className="text-xs text-muted mb-1 block">Destinataire (@handle)</label>
            <Input
              placeholder="elonmusk"
              value={toHandle}
              onChange={(e) => setToHandle(e.target.value)}
            />
          </div>
          <div>
            <label className="text-xs text-muted mb-1 block">Message</label>
            <Textarea
              rows={6}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Hey, je t'écris parce que…"
            />
          </div>
          {err && <div className="text-red-400 text-sm">{err}</div>}
          {ok && <div className="text-emerald-400 text-sm">{ok}</div>}
          <Button
            className="w-full"
            disabled={sending || !accountId || !toHandle.trim() || !text.trim()}
            onClick={sendNew}
          >
            <Send size={14} className="mr-1" />
            Envoyer
          </Button>
        </aside>
      </div>
    </div>
  );
}
