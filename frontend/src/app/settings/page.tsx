"use client"

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { useAuth } from "@/hooks/use-auth"
import { Settings, Shield, Zap, Globe } from "lucide-react"

export default function SettingsPage() {
  const { user } = useAuth()

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold flex items-center gap-3">
          <Settings className="w-8 h-8 text-primary" />
          Parametres
        </h1>
        <p className="text-muted-foreground mt-1">Configurez votre compte et vos preferences</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Profil</CardTitle>
            <CardDescription>Informations de votre compte</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-full bg-primary/20 flex items-center justify-center">
                <span className="text-2xl font-bold text-primary">
                  {user?.username?.charAt(0).toUpperCase() || "U"}
                </span>
              </div>
              <div>
                <p className="text-lg font-bold">{user?.username}</p>
                <p className="text-sm text-muted-foreground">{user?.email}</p>
                <Badge variant={user?.is_premium ? "default" : "secondary"} className="mt-1">
                  {user?.is_premium ? "Premium" : "Free"}
                </Badge>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Shield className="w-5 h-5" />
              Securite
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3 text-sm text-muted-foreground">
              <p>Les identifiants Twitter sont chiffres avec AES-256 (Fernet)</p>
              <p>Les sessions Playwright sont isolees par compte</p>
              <p>Les mots de passe ne sont jamais stockes en clair</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Zap className="w-5 h-5" />
              Automatisation
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Verification tweets planifies</span>
                <span>Toutes les 30s</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Execution engagement</span>
                <span>Toutes les 5min</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Mode</span>
                <Badge variant="success">Headless</Badge>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Globe className="w-5 h-5" />
              Plateformes futures
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {[
                { name: "YouTube", status: "Bientot" },
                { name: "Instagram", status: "Bientot" },
                { name: "TikTok", status: "Bientot" },
                { name: "LinkedIn", status: "Prevu" },
              ].map((p) => (
                <div key={p.name} className="flex justify-between items-center">
                  <span className="text-sm">{p.name}</span>
                  <Badge variant="outline">{p.status}</Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
