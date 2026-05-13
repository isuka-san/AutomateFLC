"use client"

import { useEffect, useState } from "react"
import api from "@/lib/api"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import type { TwitterAccount } from "@/types"
import {
  Users,
  Plus,
  Trash2,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Loader2,
} from "lucide-react"

export default function AccountsPage() {
  const [accounts, setAccounts] = useState<TwitterAccount[]>([])
  const [showForm, setShowForm] = useState(false)
  const [loading, setLoading] = useState<number | null>(null)
  const [form, setForm] = useState({
    username: "",
    email: "",
    password: "",
    display_name: "",
  })

  const load = () => {
    api.get("/twitter-accounts/").then((r) => setAccounts(r.data))
  }

  useEffect(() => { load() }, [])

  const addAccount = async () => {
    if (!form.username || !form.email || !form.password) return
    try {
      await api.post("/twitter-accounts/", form)
      setShowForm(false)
      setForm({ username: "", email: "", password: "", display_name: "" })
      load()
    } catch {
      alert("Erreur lors de l'ajout")
    }
  }

  const loginAccount = async (id: number) => {
    setLoading(id)
    try {
      await api.post(`/twitter-accounts/${id}/login`)
      load()
    } catch {
      alert("Echec de la connexion Twitter")
    } finally {
      setLoading(null)
    }
  }

  const deleteAccount = async (id: number) => {
    if (!confirm("Supprimer ce compte ?")) return
    await api.delete(`/twitter-accounts/${id}`)
    load()
  }

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold flex items-center gap-3">
            <Users className="w-8 h-8 text-primary" />
            Comptes Twitter
          </h1>
          <p className="text-muted-foreground mt-1">Gerez vos comptes Twitter connectes</p>
        </div>
        <Button onClick={() => setShowForm(!showForm)}>
          <Plus className="w-4 h-4 mr-2" />
          Ajouter un compte
        </Button>
      </div>

      {showForm && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Connecter un compte Twitter</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-sm font-medium mb-2 block">Username Twitter</label>
                <Input
                  placeholder="votre_username"
                  value={form.username}
                  onChange={(e) => setForm({ ...form, username: e.target.value })}
                />
              </div>
              <div>
                <label className="text-sm font-medium mb-2 block">Nom d&apos;affichage</label>
                <Input
                  placeholder="Votre Nom"
                  value={form.display_name}
                  onChange={(e) => setForm({ ...form, display_name: e.target.value })}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-sm font-medium mb-2 block">Email Twitter</label>
                <Input
                  type="email"
                  placeholder="email@example.com"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </div>
              <div>
                <label className="text-sm font-medium mb-2 block">Mot de passe Twitter</label>
                <Input
                  type="password"
                  placeholder="••••••••"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                />
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              Vos identifiants sont chiffres (AES-256) et stockes de maniere securisee.
            </p>
            <div className="flex gap-3">
              <Button onClick={addAccount}>Ajouter</Button>
              <Button variant="outline" onClick={() => setShowForm(false)}>Annuler</Button>
            </div>
          </CardContent>
        </Card>
      )}

      {accounts.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <Users className="w-12 h-12 mx-auto mb-4 opacity-50" />
            <p className="text-muted-foreground">Aucun compte connecte</p>
            <p className="text-sm text-muted-foreground mt-1">
              Ajoutez un compte Twitter pour commencer l&apos;automatisation
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {accounts.map((acc) => (
            <Card key={acc.id}>
              <CardContent className="p-6">
                <div className="flex items-center gap-4 mb-4">
                  <div className="w-14 h-14 rounded-full bg-primary/20 flex items-center justify-center">
                    <span className="text-xl font-bold text-primary">
                      {acc.username.charAt(0).toUpperCase()}
                    </span>
                  </div>
                  <div>
                    <p className="font-bold text-lg">@{acc.username}</p>
                    {acc.display_name && (
                      <p className="text-sm text-muted-foreground">{acc.display_name}</p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 mb-4 text-center">
                  <div className="p-2 rounded-lg bg-accent/50">
                    <p className="text-lg font-bold">{acc.followers_count}</p>
                    <p className="text-xs text-muted-foreground">Followers</p>
                  </div>
                  <div className="p-2 rounded-lg bg-accent/50">
                    <p className="text-lg font-bold">{acc.following_count}</p>
                    <p className="text-xs text-muted-foreground">Following</p>
                  </div>
                  <div className="p-2 rounded-lg bg-accent/50">
                    <p className="text-lg font-bold">{acc.tweets_count}</p>
                    <p className="text-xs text-muted-foreground">Tweets</p>
                  </div>
                </div>

                <div className="flex items-center justify-between mb-4">
                  <Badge variant={acc.is_authenticated ? "success" : "warning"}>
                    {acc.is_authenticated ? "Connecte" : "Non connecte"}
                  </Badge>
                  {acc.is_authenticated ? (
                    <CheckCircle2 className="w-5 h-5 text-green-500" />
                  ) : (
                    <AlertCircle className="w-5 h-5 text-yellow-500" />
                  )}
                </div>

                <div className="flex gap-2">
                  <Button
                    size="sm"
                    className="flex-1"
                    onClick={() => loginAccount(acc.id)}
                    disabled={loading === acc.id}
                  >
                    {loading === acc.id ? (
                      <Loader2 className="w-4 h-4 mr-1 animate-spin" />
                    ) : (
                      <RefreshCw className="w-4 h-4 mr-1" />
                    )}
                    {acc.is_authenticated ? "Reconnecter" : "Connecter"}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => deleteAccount(acc.id)}>
                    <Trash2 className="w-4 h-4 text-destructive" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
