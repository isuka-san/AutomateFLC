"use client"

import { useEffect, useState } from "react"
import api from "@/lib/api"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import type { AnalyticsSummary, Tweet, TwitterAccount } from "@/types"
import {
  Send,
  Heart,
  Repeat2,
  UserPlus,
  TrendingUp,
  Clock,
  AlertCircle,
  CheckCircle2,
} from "lucide-react"

export default function DashboardPage() {
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null)
  const [recentTweets, setRecentTweets] = useState<Tweet[]>([])
  const [accounts, setAccounts] = useState<TwitterAccount[]>([])

  useEffect(() => {
    api.get("/analytics/summary").then((r) => setSummary(r.data)).catch(() => {})
    api.get("/tweets/?status=posted").then((r) => setRecentTweets(r.data.slice(0, 5))).catch(() => {})
    api.get("/twitter-accounts/").then((r) => setAccounts(r.data)).catch(() => {})
  }, [])

  const stats = [
    { label: "Tweets postes", value: summary?.total_tweets_posted || 0, icon: Send, color: "text-blue-500" },
    { label: "Likes envoyes", value: summary?.total_likes_sent || 0, icon: Heart, color: "text-red-500" },
    { label: "Retweets", value: summary?.total_retweets_sent || 0, icon: Repeat2, color: "text-green-500" },
    { label: "Follows", value: summary?.total_follows_sent || 0, icon: UserPlus, color: "text-purple-500" },
    { label: "Tweets aujourd'hui", value: summary?.tweets_today || 0, icon: TrendingUp, color: "text-orange-500" },
    { label: "Engagement aujourd'hui", value: summary?.engagement_today || 0, icon: Clock, color: "text-cyan-500" },
  ]

  const statusConfig: Record<string, { label: string; variant: "success" | "warning" | "destructive" | "secondary" }> = {
    posted: { label: "Poste", variant: "success" },
    scheduled: { label: "Planifie", variant: "warning" },
    failed: { label: "Echoue", variant: "destructive" },
    draft: { label: "Brouillon", variant: "secondary" },
    posting: { label: "En cours", variant: "warning" },
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold">Dashboard</h1>
        <p className="text-muted-foreground mt-1">Vue d&apos;ensemble de votre automatisation Twitter</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {stats.map((stat) => (
          <Card key={stat.label}>
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">{stat.label}</p>
                  <p className="text-3xl font-bold mt-1">{stat.value}</p>
                </div>
                <stat.icon className={`w-8 h-8 ${stat.color}`} />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Comptes Twitter connectes</CardTitle>
          </CardHeader>
          <CardContent>
            {accounts.length === 0 ? (
              <p className="text-muted-foreground text-sm">Aucun compte connecte</p>
            ) : (
              <div className="space-y-3">
                {accounts.map((acc) => (
                  <div key={acc.id} className="flex items-center justify-between p-3 rounded-lg bg-accent/50">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-primary/20 flex items-center justify-center">
                        <span className="text-sm font-bold text-primary">
                          {acc.username.charAt(0).toUpperCase()}
                        </span>
                      </div>
                      <div>
                        <p className="font-medium">@{acc.username}</p>
                        <p className="text-xs text-muted-foreground">
                          {acc.followers_count} followers
                        </p>
                      </div>
                    </div>
                    {acc.is_authenticated ? (
                      <CheckCircle2 className="w-5 h-5 text-green-500" />
                    ) : (
                      <AlertCircle className="w-5 h-5 text-yellow-500" />
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Derniers tweets</CardTitle>
          </CardHeader>
          <CardContent>
            {recentTweets.length === 0 ? (
              <p className="text-muted-foreground text-sm">Aucun tweet recent</p>
            ) : (
              <div className="space-y-3">
                {recentTweets.map((tweet) => (
                  <div key={tweet.id} className="p-3 rounded-lg bg-accent/50">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm line-clamp-2">{tweet.content}</p>
                      <Badge variant={statusConfig[tweet.status]?.variant || "secondary"}>
                        {statusConfig[tweet.status]?.label || tweet.status}
                      </Badge>
                    </div>
                    <div className="flex gap-4 mt-2 text-xs text-muted-foreground">
                      <span>{tweet.likes_count} likes</span>
                      <span>{tweet.retweets_count} RT</span>
                      <span>{tweet.views_count} vues</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
