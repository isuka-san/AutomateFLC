"use client"

import { useEffect, useState } from "react"
import api from "@/lib/api"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import type { EngagementRule, TwitterAccount } from "@/types"
import { Zap, Plus, Power, Trash2, Heart, Repeat2, UserPlus, MessageSquare } from "lucide-react"

const ACTION_CONFIG = {
  like: { label: "Auto-Like", icon: Heart, color: "text-red-500" },
  retweet: { label: "Auto-Retweet", icon: Repeat2, color: "text-green-500" },
  follow: { label: "Auto-Follow", icon: UserPlus, color: "text-blue-500" },
  reply: { label: "Auto-Reply", icon: MessageSquare, color: "text-purple-500" },
}

export default function EngagementPage() {
  const [rules, setRules] = useState<EngagementRule[]>([])
  const [accounts, setAccounts] = useState<TwitterAccount[]>([])
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({
    name: "",
    action: "like" as const,
    keywords: "",
    twitter_account_id: 0,
    max_actions_per_hour: 10,
    max_actions_per_day: 100,
  })

  const load = () => {
    api.get("/engagement/rules").then((r) => setRules(r.data))
    api.get("/twitter-accounts/").then((r) => {
      setAccounts(r.data)
      if (r.data.length > 0 && !form.twitter_account_id) {
        setForm((f) => ({ ...f, twitter_account_id: r.data[0].id }))
      }
    })
  }

  useEffect(() => { load() }, [])

  const createRule = async () => {
    if (!form.name || !form.keywords || !form.twitter_account_id) return
    await api.post("/engagement/rules", form)
    setShowForm(false)
    setForm({ name: "", action: "like", keywords: "", twitter_account_id: accounts[0]?.id || 0, max_actions_per_hour: 10, max_actions_per_day: 100 })
    load()
  }

  const toggleRule = async (id: number) => {
    await api.post(`/engagement/rules/${id}/toggle`)
    load()
  }

  const deleteRule = async (id: number) => {
    await api.delete(`/engagement/rules/${id}`)
    load()
  }

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold flex items-center gap-3">
            <Zap className="w-8 h-8 text-primary" />
            Auto-Engagement
          </h1>
          <p className="text-muted-foreground mt-1">
            Configurez des regles pour automatiser vos interactions
          </p>
        </div>
        <Button onClick={() => setShowForm(!showForm)}>
          <Plus className="w-4 h-4 mr-2" />
          Nouvelle regle
        </Button>
      </div>

      {showForm && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Creer une regle</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-sm font-medium mb-2 block">Nom de la regle</label>
                <Input
                  placeholder="Ex: Like tweets crypto"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>
              <div>
                <label className="text-sm font-medium mb-2 block">Compte Twitter</label>
                <select
                  value={form.twitter_account_id}
                  onChange={(e) => setForm({ ...form, twitter_account_id: Number(e.target.value) })}
                  className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm"
                >
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>@{acc.username}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="text-sm font-medium mb-2 block">Action</label>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                {(Object.entries(ACTION_CONFIG) as [string, typeof ACTION_CONFIG.like][]).map(([key, cfg]) => (
                  <button
                    key={key}
                    onClick={() => setForm({ ...form, action: key as typeof form.action })}
                    className={`p-3 rounded-lg border text-center transition-colors ${
                      form.action === key ? "border-primary bg-primary/10" : "border-border hover:border-primary/50"
                    }`}
                  >
                    <cfg.icon className={`w-5 h-5 mx-auto mb-1 ${cfg.color}`} />
                    <p className="text-xs font-medium">{cfg.label}</p>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-sm font-medium mb-2 block">Mots-cles (separes par des virgules)</label>
              <Input
                placeholder="crypto, bitcoin, ethereum, #BTC"
                value={form.keywords}
                onChange={(e) => setForm({ ...form, keywords: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-sm font-medium mb-2 block">Max actions / heure</label>
                <Input
                  type="number"
                  value={form.max_actions_per_hour}
                  onChange={(e) => setForm({ ...form, max_actions_per_hour: Number(e.target.value) })}
                />
              </div>
              <div>
                <label className="text-sm font-medium mb-2 block">Max actions / jour</label>
                <Input
                  type="number"
                  value={form.max_actions_per_day}
                  onChange={(e) => setForm({ ...form, max_actions_per_day: Number(e.target.value) })}
                />
              </div>
            </div>

            <div className="flex gap-3">
              <Button onClick={createRule}>Creer la regle</Button>
              <Button variant="outline" onClick={() => setShowForm(false)}>Annuler</Button>
            </div>
          </CardContent>
        </Card>
      )}

      {rules.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <Zap className="w-12 h-12 mx-auto mb-4 opacity-50" />
            <p className="text-muted-foreground">Aucune regle d&apos;engagement configuree</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {rules.map((rule) => {
            const cfg = ACTION_CONFIG[rule.action]
            return (
              <Card key={rule.id}>
                <CardContent className="p-4">
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3">
                      <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${rule.is_active ? "bg-primary/10" : "bg-muted"}`}>
                        <cfg.icon className={`w-5 h-5 ${rule.is_active ? cfg.color : "text-muted-foreground"}`} />
                      </div>
                      <div>
                        <p className="font-medium">{rule.name}</p>
                        <p className="text-xs text-muted-foreground">{cfg.label}</p>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <Button size="icon" variant="ghost" onClick={() => toggleRule(rule.id)}>
                        <Power className={`w-4 h-4 ${rule.is_active ? "text-green-500" : "text-muted-foreground"}`} />
                      </Button>
                      <Button size="icon" variant="ghost" onClick={() => deleteRule(rule.id)}>
                        <Trash2 className="w-4 h-4 text-destructive" />
                      </Button>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-1">
                    {rule.keywords.split(",").map((kw, i) => (
                      <Badge key={i} variant="secondary" className="text-xs">{kw.trim()}</Badge>
                    ))}
                  </div>

                  <div className="mt-3 flex justify-between text-xs text-muted-foreground">
                    <span>{rule.actions_today} / {rule.max_actions_per_day} aujourd&apos;hui</span>
                    <Badge variant={rule.is_active ? "success" : "secondary"}>
                      {rule.is_active ? "Actif" : "Inactif"}
                    </Badge>
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}
