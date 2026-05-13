"use client"

import { useEffect, useState } from "react"
import api from "@/lib/api"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import type { Tweet } from "@/types"
import { Calendar, Clock, Trash2, Send, AlertCircle } from "lucide-react"
import { format } from "date-fns"
import { fr } from "date-fns/locale"

export default function SchedulerPage() {
  const [tweets, setTweets] = useState<Tweet[]>([])
  const [filter, setFilter] = useState<string>("all")

  const loadTweets = () => {
    const params = filter !== "all" ? `?status=${filter}` : ""
    api.get(`/tweets/${params}`).then((r) => setTweets(r.data))
  }

  useEffect(() => { loadTweets() }, [filter])

  const deleteTweet = async (id: number) => {
    await api.delete(`/tweets/${id}`)
    loadTweets()
  }

  const postNow = async (id: number) => {
    try {
      await api.post(`/tweets/${id}/post-now`)
      loadTweets()
    } catch {
      alert("Erreur lors du post")
    }
  }

  const statusConfig: Record<string, { label: string; variant: "success" | "warning" | "destructive" | "secondary" }> = {
    posted: { label: "Poste", variant: "success" },
    scheduled: { label: "Planifie", variant: "warning" },
    failed: { label: "Echoue", variant: "destructive" },
    draft: { label: "Brouillon", variant: "secondary" },
    posting: { label: "En cours...", variant: "warning" },
  }

  const filters = [
    { value: "all", label: "Tous" },
    { value: "scheduled", label: "Planifies" },
    { value: "draft", label: "Brouillons" },
    { value: "posted", label: "Postes" },
    { value: "failed", label: "Echoues" },
  ]

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold flex items-center gap-3">
          <Calendar className="w-8 h-8 text-primary" />
          Planificateur
        </h1>
        <p className="text-muted-foreground mt-1">Gerez tous vos tweets planifies et brouillons</p>
      </div>

      <div className="flex gap-2">
        {filters.map((f) => (
          <Button
            key={f.value}
            variant={filter === f.value ? "default" : "outline"}
            size="sm"
            onClick={() => setFilter(f.value)}
          >
            {f.label}
          </Button>
        ))}
      </div>

      {tweets.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <Calendar className="w-12 h-12 mx-auto mb-4 opacity-50" />
            <p className="text-muted-foreground">Aucun tweet dans cette categorie</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {tweets.map((tweet) => (
            <Card key={tweet.id}>
              <CardContent className="p-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-2">
                      <Badge variant={statusConfig[tweet.status]?.variant || "secondary"}>
                        {statusConfig[tweet.status]?.label || tweet.status}
                      </Badge>
                      {tweet.thread_group_id && <Badge variant="outline">Thread</Badge>}
                      {tweet.ai_generated && <Badge variant="outline">IA</Badge>}
                    </div>
                    <p className="text-sm">{tweet.content}</p>
                    <div className="flex gap-4 mt-2 text-xs text-muted-foreground">
                      {tweet.scheduled_at && (
                        <span className="flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {format(new Date(tweet.scheduled_at), "PPp", { locale: fr })}
                        </span>
                      )}
                      {tweet.posted_at && (
                        <span>Poste le {format(new Date(tweet.posted_at), "PPp", { locale: fr })}</span>
                      )}
                      {tweet.error_message && (
                        <span className="flex items-center gap-1 text-destructive">
                          <AlertCircle className="w-3 h-3" />
                          {tweet.error_message}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    {(tweet.status === "draft" || tweet.status === "scheduled") && (
                      <Button size="sm" onClick={() => postNow(tweet.id)}>
                        <Send className="w-3 h-3 mr-1" />
                        Poster
                      </Button>
                    )}
                    {tweet.status !== "posted" && (
                      <Button size="sm" variant="ghost" onClick={() => deleteTweet(tweet.id)}>
                        <Trash2 className="w-3 h-3" />
                      </Button>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
