"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { Badge, Button, Card, Input, Select, Textarea } from "@/components/ui";
import { Sparkles, Send } from "lucide-react";

export default function AiPage() {
  const router = useRouter();
  const [topic, setTopic] = useState("");
  const [tone, setTone] = useState("punchy");
  const [format, setFormat] = useState<"single" | "thread">("single");
  const [length, setLength] = useState(5);
  const [language, setLanguage] = useState("fr");
  const [audience, setAudience] = useState("");
  const [extra, setExtra] = useState("");
  const [busy, setBusy] = useState(false);
  const [tweets, setTweets] = useState<string[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [accounts, setAccounts] = useState<any[]>([]);
  const [accountId, setAccountId] = useState("");

  useEffect(() => {
    api.accounts().then((r) => {
      setAccounts(r.accounts);
      if (r.accounts[0]) setAccountId(r.accounts[0].id);
    });
  }, []);

  async function generate() {
    setBusy(true);
    setErr(null);
    try {
      const { tweets } = await api.generate({
        topic,
        tone,
        format,
        length: format === "thread" ? length : undefined,
        language,
        audience: audience || undefined,
        extraInstructions: extra || undefined,
      });
      setTweets(tweets);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function publishAs(kind: "SINGLE" | "THREAD", selected: string[]) {
    if (!accountId || !selected.length) return;
    await api.createPost({
      accountId,
      kind,
      items: selected.map((t) => ({ text: t })),
    });
    router.push("/dashboard/queue");
  }

  return (
    <div className="p-8 space-y-6 max-w-4xl">
      <div>
        <h1 className="text-3xl font-bold flex items-center gap-2">
          <Sparkles className="text-accent" /> Générateur IA
        </h1>
        <p className="text-muted mt-1">
          Claude t'écrit des tweets ou des threads pertinents. Affine, édite, publie.
        </p>
      </div>

      <Card className="space-y-4">
        <div>
          <label className="text-sm text-muted mb-1 block">Sujet</label>
          <Textarea
            rows={3}
            placeholder="Ex: pourquoi la plupart des devs sous-estiment la valeur du design system"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
          />
        </div>
        <div className="grid md:grid-cols-4 gap-3">
          <div>
            <label className="text-xs text-muted mb-1 block">Ton</label>
            <Select value={tone} onChange={(e) => setTone(e.target.value)}>
              <option value="punchy">Punchy</option>
              <option value="educational">Éducatif</option>
              <option value="casual">Casual</option>
              <option value="controversial">Polémique</option>
              <option value="inspirational">Inspirant</option>
            </Select>
          </div>
          <div>
            <label className="text-xs text-muted mb-1 block">Format</label>
            <Select value={format} onChange={(e) => setFormat(e.target.value as any)}>
              <option value="single">Tweets (5 idées)</option>
              <option value="thread">Thread</option>
            </Select>
          </div>
          {format === "thread" && (
            <div>
              <label className="text-xs text-muted mb-1 block">Nb tweets</label>
              <Input
                type="number"
                min={2}
                max={20}
                value={length}
                onChange={(e) => setLength(Number(e.target.value))}
              />
            </div>
          )}
          <div>
            <label className="text-xs text-muted mb-1 block">Langue</label>
            <Select value={language} onChange={(e) => setLanguage(e.target.value)}>
              <option value="fr">FR</option>
              <option value="en">EN</option>
              <option value="es">ES</option>
            </Select>
          </div>
        </div>
        <div className="grid md:grid-cols-2 gap-3">
          <div>
            <label className="text-xs text-muted mb-1 block">Audience (optionnel)</label>
            <Input value={audience} onChange={(e) => setAudience(e.target.value)} placeholder="devs seniors, fondateurs, marketeurs…" />
          </div>
          <div>
            <label className="text-xs text-muted mb-1 block">Instructions supplémentaires</label>
            <Input value={extra} onChange={(e) => setExtra(e.target.value)} placeholder="évite les chiffres, termine par une question…" />
          </div>
        </div>
        {err && <div className="text-red-400 text-sm">{err}</div>}
        <div className="flex justify-end">
          <Button onClick={generate} disabled={!topic.trim() || busy}>
            <Sparkles size={14} className="mr-1" />
            {busy ? "Génération…" : "Générer"}
          </Button>
        </div>
      </Card>

      {tweets.length > 0 && (
        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Résultats</h2>
            <div className="flex items-center gap-2 text-xs text-muted">
              Compte :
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
            </div>
          </div>

          <div className="space-y-2">
            {tweets.map((t, i) => (
              <EditableTweet
                key={i}
                value={t}
                onChange={(v) => setTweets((prev) => prev.map((x, idx) => (idx === i ? v : x)))}
                onPublish={() => publishAs("SINGLE", [t])}
                index={i + 1}
              />
            ))}
          </div>

          {format === "thread" && (
            <div className="flex justify-end pt-2 border-t border-border">
              <Button onClick={() => publishAs("THREAD", tweets)} disabled={!accountId}>
                <Send size={14} className="mr-1" /> Publier le thread
              </Button>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}

function EditableTweet({
  value,
  onChange,
  onPublish,
  index,
}: {
  value: string;
  onChange: (v: string) => void;
  onPublish: () => void;
  index: number;
}) {
  return (
    <div className="border border-border rounded-lg p-3 space-y-2">
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted">#{index}</span>
        <Badge tone={value.length > 280 ? "danger" : "neutral"}>{value.length}/280</Badge>
      </div>
      <Textarea rows={3} value={value} onChange={(e) => onChange(e.target.value)} />
      <div className="flex justify-end">
        <Button size="sm" variant="secondary" onClick={onPublish}>
          Publier seul
        </Button>
      </div>
    </div>
  );
}
