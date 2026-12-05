"use client";

import React, { useState } from "react";
import {
  ExternalLink,
  Monitor,
  Radio,
  RefreshCw,
  Smartphone,
} from "lucide-react";

export default function StagePage() {
  const [reloadKey, setReloadKey] = useState(0);

  return (
    <div className="min-h-dvh lg:h-dvh bg-slate-950 text-slate-100 flex flex-col overflow-x-hidden lg:overflow-hidden">
      {/* Minimal Studio Recording Header */}
      <header className="h-11 px-3 sm:px-4 bg-slate-950 border-b border-slate-800 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-sky-500 to-indigo-600 flex items-center justify-center shrink-0">
            <Radio className="w-4 h-4 text-white" />
          </div>
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-[10px] font-bold uppercase tracking-wider shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              Live Sync
            </span>
            <h1 className="text-xs sm:text-sm font-bold text-white truncate">
              Floodly Live Multi-User Stage — Real-Time Sync Across 3 Isolated Sessions
            </h1>
          </div>
        </div>

        {/* Standalone Tab Links + Reload */}
        <div className="flex items-center gap-1.5 shrink-0">
          <a
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] font-semibold text-slate-200 transition-colors"
          >
            <span>/</span>
            <ExternalLink className="w-3 h-3 text-sky-400" />
          </a>
          <a
            href="/neighbor"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] font-semibold text-slate-200 transition-colors"
          >
            <span>/neighbor</span>
            <ExternalLink className="w-3 h-3 text-emerald-400" />
          </a>
          <a
            href="/ops"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] font-semibold text-slate-200 transition-colors"
          >
            <span>/ops</span>
            <ExternalLink className="w-3 h-3 text-fuchsia-400" />
          </a>
          <button
            type="button"
            onClick={() => setReloadKey((k) => k + 1)}
            title="Reload all 3 stage frames"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-800 text-[11px] font-medium text-slate-400 hover:text-slate-200 transition-colors"
          >
            <RefreshCw className="w-3 h-3" />
          </button>
        </div>
      </header>

      {/* 3-Column Widescreen Studio Workspace (Viewport-Locked at h-dvh on Desktop) */}
      <main className="flex-1 min-h-0 p-2.5 flex flex-col lg:flex-row gap-2.5 lg:overflow-hidden bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-slate-900 via-slate-950 to-slate-950">
        {/* Community User 1 Mobile Frame (defaults to Report tab) */}
        <section className="w-full lg:w-[315px] xl:w-[368px] 2xl:w-[390px] shrink-0 flex flex-col h-[82dvh] lg:h-full lg:min-h-0">
          <div className="flex items-center justify-between gap-2 px-1 pb-1 shrink-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="w-2 h-2 rounded-full bg-sky-400 shrink-0" />
              <Smartphone className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <h2
                title="Community User 1 — Report / Request / Help (/?frame=user1)"
                className="text-[11px] font-bold text-slate-100 truncate"
              >
                Community User 1 — Report / Request / Help (/?frame=user1)
              </h2>
            </div>
            <a
              href="/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[10px] font-mono text-slate-400 hover:text-sky-300 shrink-0"
            >
              Pop out ↗
            </a>
          </div>

          <div className="flex-1 min-h-0 rounded-[26px] p-1.5 bg-slate-900 border-2 border-slate-700/90 shadow-2xl shadow-black/60 flex flex-col">
            {/* Subtle Phone Notch Bar */}
            <div className="h-3.5 flex items-center justify-center shrink-0 mb-1">
              <div className="w-16 h-1.5 rounded-full bg-slate-800" />
            </div>
            <div className="flex-1 min-h-0 rounded-[18px] overflow-hidden bg-white border border-slate-800">
              <iframe
                key={`user1-${reloadKey}`}
                src="/?frame=user1"
                title="Community User 1 — Report / Request / Help (/?frame=user1)"
                allow="geolocation; microphone; camera; clipboard-write"
                className="block w-full h-full border-0"
              />
            </div>
          </div>
        </section>

        {/* Community User 2 Mobile Frame (defaults to Help Nearby tab) */}
        <section className="w-full lg:w-[315px] xl:w-[368px] 2xl:w-[390px] shrink-0 flex flex-col h-[82dvh] lg:h-full lg:min-h-0">
          <div className="flex items-center justify-between gap-2 px-1 pb-1 shrink-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
              <Smartphone className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <h2
                title="Community User 2 — Report / Request / Help (/neighbor?frame=user2)"
                className="text-[11px] font-bold text-slate-100 truncate"
              >
                Community User 2 — Report / Request / Help (/neighbor?frame=user2)
              </h2>
            </div>
            <a
              href="/neighbor"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[10px] font-mono text-slate-400 hover:text-emerald-300 shrink-0"
            >
              Pop out ↗
            </a>
          </div>

          <div className="flex-1 min-h-0 rounded-[26px] p-1.5 bg-slate-900 border-2 border-slate-700/90 shadow-2xl shadow-black/60 flex flex-col">
            {/* Subtle Phone Notch Bar */}
            <div className="h-3.5 flex items-center justify-center shrink-0 mb-1">
              <div className="w-16 h-1.5 rounded-full bg-slate-800" />
            </div>
            <div className="flex-1 min-h-0 rounded-[18px] overflow-hidden bg-white border border-slate-800">
              <iframe
                key={`user2-${reloadKey}`}
                src="/neighbor?frame=user2"
                title="Community User 2 — Report / Request / Help (/neighbor?frame=user2)"
                allow="geolocation; microphone; camera; clipboard-write"
                className="block w-full h-full border-0"
              />
            </div>
          </div>
        </section>

        {/* User 3: Council Command & Gemini X-Ray Widescreen Monitor Frame */}
        <section className="flex-1 min-w-0 flex flex-col h-[84dvh] lg:h-full lg:min-h-0">
          <div className="flex items-center justify-between gap-2 px-1 pb-1 shrink-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="w-2 h-2 rounded-full bg-fuchsia-400 shrink-0" />
              <Monitor className="w-3.5 h-3.5 text-fuchsia-400 shrink-0" />
              <h2 className="text-xs font-bold text-slate-100 truncate">
                User 3: Council Command &amp; Gemini X-Ray (/ops)
              </h2>
            </div>
            <a
              href="/ops"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[10px] font-mono text-slate-400 hover:text-fuchsia-300 shrink-0"
            >
              Pop out ↗
            </a>
          </div>

          <div className="flex-1 min-h-0 rounded-2xl p-1.5 bg-slate-900 border-2 border-slate-700/90 shadow-2xl shadow-black/60 flex flex-col">
            {/* Subtle Desktop Monitor Chrome */}
            <div className="h-4 px-2 flex items-center justify-between shrink-0 mb-1">
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-rose-500/80" />
                <span className="w-2 h-2 rounded-full bg-amber-400/80" />
                <span className="w-2 h-2 rounded-full bg-emerald-400/80" />
              </div>
              <span className="text-[10px] font-mono text-slate-400 truncate">
                floodly.local/ops · Municipal EOC
              </span>
              <span className="w-8" />
            </div>
            <div className="flex-1 min-h-0 rounded-xl overflow-hidden bg-slate-100 border border-slate-800">
              <iframe
                key={`ops-${reloadKey}`}
                src="/ops?frame=ops"
                title="User 3: Council Command & Gemini X-Ray (/ops)"
                allow="geolocation; microphone; camera; clipboard-write"
                className="block w-full h-full border-0"
              />
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
