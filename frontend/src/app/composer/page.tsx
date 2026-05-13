"use client"

import { useState, useEffect } from "react"
import api from "@/lib/api"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import type { TwitterAccount } from "@/types"
import { Send, Clock, Save, Sparkles } from "lucide-react"

export default function ComposerPage() {
  const [content, setContent] = useState("")
  const [accounts, setAccounts] = useState<TwitterAccount[]>([])
  const [selectedAccount, setSelectedAccount] = useState<number | null>(null)
  const [scheduledAt, setScheduledAt] = useState("")
  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState("")

  useEffect(() => {
    api.get("/twitter-accounts/").then((r) => {
      setAccounts(r.data)
      if (r.data.length > 0) setSelectedAccount(r.data[0].id)
    })
  }, [])

  const charCount = content.length
  const isOverLimit = charCount > 280

  const handleSubmit = async (status: "draft" | "scheduled" | "post-now") => {
    if (!selectedAccount || !content.trim()) return
    setLoading(true)
    setSuccess("")

    try {
      if (status === "post-now") {
        const { data } = await api.post("/tweets/", {
          twitter_account_id: selectedAccount,
          content,
          scheduled_at: null,
        })
        await api.post(`/tweets/${data.id}/post-now`)
        setSuccess("Tweet poste avec succes !")
      } else {
        await api.post("/tweets/", {
          twitter_account_id: selectedAccount,
          content,
          scheduled_at: status === "scheduled" ? scheduledAt || null : null,
        })
        setSuccess(status === "scheduled" ? "Tweet planifie !" : "Brouillon sauvegarde !")
      }
      setContent("")
    } catch {
      setSuccess("Erreur lors de l'envoi")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold">Composer un Tweet</h1>
        <p className="text-muted-foreground mt-1">Redigez, planifiez ou publiez instantanement</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-4">
          <Card>
            <CardContent className="p-6">
              <div className="space-y-4">
                <div>
                  <label className="text-sm font-medium mb-2 block">Compte Twitter</label>
                  <select
                    value={selectedAccount || ""}
                    onChange={(e) => setSelectedAccount(Number(e.target.value))}
                    className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm"
                  >
                    {accounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        @{acc.username}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-sm font-medium mb-2 block">Contenu du tweet</label>
                  <textarea
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    placeholder="Qu'avez-vous en tete ?"
                    className="w-full min-h-[150px] rounded-md border border-input bg-background px-3 py-2 text-sm resize-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                  <div className="flex justify-between mt-2">
                    <span className="text-xs text-muted-foreground">
                      {isOverLimit ? "Trop long !" : ""}
                    </span>
                    <span className={`text-sm font-medium ${isOverLimit ? "text-destructive" : charCount > 250 ? "text-yellow-500" : "text-muted-foreground"}`}>
                      {charCount}/280
                    </span>
                  </div>
                </div>

                <div>
                  <label className="text-sm font-medium mb-2 block">Planifier (optionnel)</label>
                  <Input
                    type="datetime-local"
                    value={scheduledAt}
                    onChange={(e) => setScheduledAt(e.target.value)}
                  />
                </div>

                {success && (
                  <div className="p-3 rounded-lg bg-green-500/10 text-green-500 text-sm">{success}</div>
                )}

                <div className="flex gap-3">
                  <Button
                    onClick={() => handleSubmit("post-now")}
                    disabled={loading || isOverLimit || !content.trim()}
                  >
                    <Send className="w-4 h-4 mr-2" />
                    Poster maintenant
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => handleSubmit("scheduled")}
                    disabled={loading || isOverLimit || !content.trim() || !scheduledAt}
                  >
                    <Clock className="w-4 h-4 mr-2" />
                    Planifier
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => handleSubmit("draft")}
                    disabled={loading || !content.trim()}
                  >
                    <Save className="w-4 h-4 mr-2" />
                    Brouillon
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <div>
          <Card>
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-primary" />
                Apercu
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="p-4 rounded-xl bg-accent/50 border">
                <div className="flex items-center gap-3 mb-3">
                  <div className="w-10 h-10 rounded-full bg-primary/20" />
                  <div>
                    <p className="font-bold text-sm">
                      {accounts.find((a) => a.id === selectedAccount)?.display_name || "Votre nom"}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      @{accounts.find((a) => a.id === selectedAccount)?.username || "username"}
                    </p>
                  </div>
                </div>
                <p className="text-sm whitespace-pre-wrap">
                  {content || "Votre tweet apparaitra ici..."}
                </p>
                {charCount > 0 && (
                  <div className="flex gap-4 mt-4 pt-3 border-t text-xs text-muted-foreground">
                    <span>0 likes</span>
                    <span>0 retweets</span>
                    <span>0 reponses</span>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
