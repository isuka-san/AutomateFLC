"use client"

import { useState, useEffect } from "react"
import api from "@/lib/api"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import type { TwitterAccount, AITweetResponse } from "@/types"
import { Bot, Sparkles, Copy, Send, Clock, Loader2 } from "lucide-react"

const STYLES = [
  { value: "viral", label: "Viral", desc: "Maximiser l'engagement" },
  { value: "educational", label: "Educatif", desc: "Partager des connaissances" },
  { value: "controversial", label: "Controversé", desc: "Provoquer le débat" },
  { value: "funny", label: "Humour", desc: "Faire rire" },
  { value: "inspirational", label: "Inspirant", desc: "Motiver" },
  { value: "storytelling", label: "Storytelling", desc: "Raconter une histoire" },
]

export default function AIGeneratorPage() {
  const [topic, setTopic] = useState("")
  const [style, setStyle] = useState("viral")
  const [threadMode, setThreadMode] = useState(false)
  const [count, setCount] = useState(5)
  const [loading, setLoading] = useState(false)
  const [results, setResults] = useState<string[]>([])
  const [accounts, setAccounts] = useState<TwitterAccount[]>([])
  const [selectedAccount, setSelectedAccount] = useState<number | null>(null)
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null)

  useEffect(() => {
    api.get("/twitter-accounts/").then((r) => {
      setAccounts(r.data)
      if (r.data.length > 0) setSelectedAccount(r.data[0].id)
    })
  }, [])

  const generate = async () => {
    if (!topic.trim()) return
    setLoading(true)
    setResults([])
    try {
      const { data } = await api.post<AITweetResponse>("/tweets/ai/generate", {
        topic,
        style,
        language: "fr",
        count,
        max_length: 280,
        include_hashtags: true,
        thread_mode: threadMode,
        thread_count: count,
      })
      setResults(data.tweets)
    } catch {
      setResults(["Erreur lors de la generation. Verifiez votre cle API Anthropic."])
    } finally {
      setLoading(false)
    }
  }

  const copyToClipboard = (text: string, index: number) => {
    navigator.clipboard.writeText(text)
    setCopiedIndex(index)
    setTimeout(() => setCopiedIndex(null), 2000)
  }

  const scheduleGenerated = async (content: string) => {
    if (!selectedAccount) return
    try {
      await api.post("/tweets/", {
        twitter_account_id: selectedAccount,
        content,
      })
      alert("Tweet ajoute aux brouillons !")
    } catch {
      alert("Erreur")
    }
  }

  const postNow = async (content: string) => {
    if (!selectedAccount) return
    try {
      const { data } = await api.post("/tweets/", {
        twitter_account_id: selectedAccount,
        content,
      })
      await api.post(`/tweets/${data.id}/post-now`)
      alert("Tweet poste !")
    } catch {
      alert("Erreur lors du post")
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold flex items-center gap-3">
          <Bot className="w-8 h-8 text-primary" />
          Generateur IA
        </h1>
        <p className="text-muted-foreground mt-1">
          Generez des tweets viraux avec l&apos;intelligence artificielle
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Configuration</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <label className="text-sm font-medium mb-2 block">Sujet / Theme</label>
                <Input
                  placeholder="Ex: productivite, crypto, IA, marketing..."
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                />
              </div>

              <div>
                <label className="text-sm font-medium mb-2 block">Style</label>
                <div className="grid grid-cols-2 gap-2">
                  {STYLES.map((s) => (
                    <button
                      key={s.value}
                      onClick={() => setStyle(s.value)}
                      className={`p-3 rounded-lg border text-left transition-colors ${
                        style === s.value
                          ? "border-primary bg-primary/10"
                          : "border-border hover:border-primary/50"
                      }`}
                    >
                      <p className="text-sm font-medium">{s.label}</p>
                      <p className="text-xs text-muted-foreground">{s.desc}</p>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-sm font-medium mb-2 block">Compte</label>
                <select
                  value={selectedAccount || ""}
                  onChange={(e) => setSelectedAccount(Number(e.target.value))}
                  className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm"
                >
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>@{acc.username}</option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-3">
                <label className="text-sm font-medium">Mode Thread</label>
                <button
                  onClick={() => setThreadMode(!threadMode)}
                  className={`w-11 h-6 rounded-full transition-colors ${
                    threadMode ? "bg-primary" : "bg-muted"
                  }`}
                >
                  <div className={`w-5 h-5 rounded-full bg-white transition-transform ${
                    threadMode ? "translate-x-5" : "translate-x-0.5"
                  }`} />
                </button>
              </div>

              <div>
                <label className="text-sm font-medium mb-2 block">
                  Nombre {threadMode ? "de tweets dans le thread" : "de tweets"}
                </label>
                <Input
                  type="number"
                  min={1}
                  max={15}
                  value={count}
                  onChange={(e) => setCount(Number(e.target.value))}
                />
              </div>

              <Button onClick={generate} className="w-full" disabled={loading || !topic.trim()}>
                {loading ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4 mr-2" />
                )}
                {loading ? "Generation en cours..." : "Generer"}
              </Button>
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">
                Resultats {results.length > 0 && `(${results.length})`}
              </CardTitle>
              <CardDescription>
                {threadMode ? "Thread genere" : "Selectionnez un tweet pour l'utiliser"}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {results.length === 0 && !loading && (
                <div className="text-center py-12 text-muted-foreground">
                  <Bot className="w-12 h-12 mx-auto mb-4 opacity-50" />
                  <p>Les tweets generes apparaitront ici</p>
                </div>
              )}

              {loading && (
                <div className="text-center py-12">
                  <Loader2 className="w-8 h-8 mx-auto mb-4 animate-spin text-primary" />
                  <p className="text-muted-foreground">L&apos;IA genere vos tweets...</p>
                </div>
              )}

              <div className="space-y-3">
                {results.map((tweet, i) => (
                  <div key={i} className="p-4 rounded-lg border bg-accent/30 group">
                    <div className="flex items-start justify-between gap-3">
                      {threadMode && (
                        <Badge variant="outline" className="shrink-0">{i + 1}/{results.length}</Badge>
                      )}
                      <p className="text-sm flex-1">{tweet}</p>
                    </div>
                    <div className="flex items-center justify-between mt-3 pt-3 border-t">
                      <span className="text-xs text-muted-foreground">{tweet.length}/280</span>
                      <div className="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => copyToClipboard(tweet, i)}
                        >
                          <Copy className="w-3 h-3 mr-1" />
                          {copiedIndex === i ? "Copie !" : "Copier"}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => scheduleGenerated(tweet)}
                        >
                          <Clock className="w-3 h-3 mr-1" />
                          Brouillon
                        </Button>
                        <Button
                          size="sm"
                          variant="default"
                          onClick={() => postNow(tweet)}
                        >
                          <Send className="w-3 h-3 mr-1" />
                          Poster
                        </Button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
