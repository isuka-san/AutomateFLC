"use client"

import { useEffect, useState } from "react"
import api from "@/lib/api"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import type { AnalyticsSummary, DailyStats } from "@/types"
import {
  BarChart3,
  Send,
  Heart,
  Repeat2,
  UserPlus,
  MessageSquare,
  TrendingUp,
  Activity,
} from "lucide-react"
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
} from "recharts"

export default function AnalyticsPage() {
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null)
  const [dailyStats, setDailyStats] = useState<DailyStats[]>([])

  useEffect(() => {
    api.get("/analytics/summary").then((r) => setSummary(r.data)).catch(() => {})
    api.get("/analytics/daily?days=30").then((r) => setDailyStats(r.data)).catch(() => {})
  }, [])

  const stats = [
    { label: "Total Tweets", value: summary?.total_tweets_posted || 0, icon: Send, color: "text-blue-500", bg: "bg-blue-500/10" },
    { label: "Total Likes", value: summary?.total_likes_sent || 0, icon: Heart, color: "text-red-500", bg: "bg-red-500/10" },
    { label: "Total Retweets", value: summary?.total_retweets_sent || 0, icon: Repeat2, color: "text-green-500", bg: "bg-green-500/10" },
    { label: "Total Follows", value: summary?.total_follows_sent || 0, icon: UserPlus, color: "text-purple-500", bg: "bg-purple-500/10" },
    { label: "Total Replies", value: summary?.total_replies_sent || 0, icon: MessageSquare, color: "text-orange-500", bg: "bg-orange-500/10" },
    { label: "Followers gagnes", value: summary?.followers_gained || 0, icon: TrendingUp, color: "text-cyan-500", bg: "bg-cyan-500/10" },
  ]

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold flex items-center gap-3">
          <BarChart3 className="w-8 h-8 text-primary" />
          Analytics
        </h1>
        <p className="text-muted-foreground mt-1">Suivez vos performances et votre croissance</p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        {stats.map((stat) => (
          <Card key={stat.label}>
            <CardContent className="p-4 text-center">
              <div className={`w-10 h-10 rounded-lg ${stat.bg} flex items-center justify-center mx-auto mb-2`}>
                <stat.icon className={`w-5 h-5 ${stat.color}`} />
              </div>
              <p className="text-2xl font-bold">{stat.value}</p>
              <p className="text-xs text-muted-foreground">{stat.label}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Activity className="w-5 h-5 text-primary" />
              Activite (30 jours)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-[300px]">
              {dailyStats.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={dailyStats}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis
                      dataKey="date"
                      tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                      tickFormatter={(v) => v.slice(5)}
                    />
                    <YAxis tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "hsl(var(--card))",
                        border: "1px solid hsl(var(--border))",
                        borderRadius: "8px",
                      }}
                    />
                    <Area type="monotone" dataKey="tweets" stroke="#3b82f6" fill="#3b82f6" fillOpacity={0.1} />
                    <Area type="monotone" dataKey="likes" stroke="#ef4444" fill="#ef4444" fillOpacity={0.1} />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-muted-foreground">
                  Pas encore de donnees
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-primary" />
              Engagement par type
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-[300px]">
              {dailyStats.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={dailyStats}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis
                      dataKey="date"
                      tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                      tickFormatter={(v) => v.slice(5)}
                    />
                    <YAxis tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "hsl(var(--card))",
                        border: "1px solid hsl(var(--border))",
                        borderRadius: "8px",
                      }}
                    />
                    <Bar dataKey="likes" fill="#ef4444" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="retweets" fill="#22c55e" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="follows" fill="#a855f7" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-muted-foreground">
                  Pas encore de donnees
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
