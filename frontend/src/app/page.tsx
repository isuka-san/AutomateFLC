"use client";

import Link from "next/link";
import { Button } from "@/components/ui";

export default function Home() {
  return (
    <main className="min-h-screen flex flex-col">
      <header className="flex items-center justify-between px-6 py-4 border-b border-border">
        <div className="font-semibold text-lg">AutomateFLC</div>
        <div className="flex gap-2">
          <Link href="/login"><Button variant="ghost">Login</Button></Link>
          <Link href="/register"><Button>Register</Button></Link>
        </div>
      </header>
      <section className="flex-1 flex items-center justify-center px-6">
        <div className="max-w-3xl text-center space-y-6">
          <h1 className="text-5xl font-bold tracking-tight">
            Automatise tes réseaux.<br />
            <span className="text-accent">Reprends ton temps.</span>
          </h1>
          <p className="text-lg text-muted">
            Planifie, génère et publie sur <b>Twitter/X</b> sans API. Prochainement
            YouTube, Instagram, TikTok — avec génération IA de contenus et de visuels.
          </p>
          <div className="flex gap-3 justify-center">
            <Link href="/register"><Button size="lg">Commencer</Button></Link>
            <Link href="/login"><Button size="lg" variant="secondary">J'ai déjà un compte</Button></Link>
          </div>
        </div>
      </section>
    </main>
  );
}
