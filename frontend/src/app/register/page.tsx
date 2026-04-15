"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { api, setToken } from "@/lib/api";
import { Button, Card, Input } from "@/components/ui";

export default function RegisterPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setErr(null);
    try {
      const { token } = await api.register(email, password, name || undefined);
      setToken(token);
      router.push("/dashboard");
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center p-6">
      <Card className="w-full max-w-md space-y-5">
        <h1 className="text-2xl font-bold">Créer un compte</h1>
        <form onSubmit={submit} className="space-y-4">
          <div>
            <label className="text-sm text-muted mb-1 block">Nom (optionnel)</label>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <label className="text-sm text-muted mb-1 block">Email</label>
            <Input value={email} onChange={(e) => setEmail(e.target.value)} type="email" required />
          </div>
          <div>
            <label className="text-sm text-muted mb-1 block">Mot de passe (8+ caractères)</label>
            <Input value={password} onChange={(e) => setPassword(e.target.value)} type="password" minLength={8} required />
          </div>
          {err && <div className="text-red-400 text-sm">{err}</div>}
          <Button className="w-full" disabled={loading}>{loading ? "…" : "S'inscrire"}</Button>
        </form>
        <p className="text-sm text-muted text-center">
          Déjà inscrit ? <Link href="/login" className="text-accent">Se connecter</Link>
        </p>
      </Card>
    </main>
  );
}
