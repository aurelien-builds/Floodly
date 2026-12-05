"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Bike,
  Car,
  CheckCircle2,
  Droplets,
  Footprints,
  Globe,
  HandHeart,
  LifeBuoy,
  Loader2,
  MapPin,
  MessageCircleHeart,
  Shield,
  ShieldAlert,
  Sparkles,
  UserRound,
  Volume2,
  X,
} from "lucide-react";
import { FloodGoogleMap } from "@/components/FloodGoogleMap";
import { ProtectedAidChat } from "@/components/ProtectedAidChat";
import {
  syncMutationToFirestoreAndTabs,
  useFloodlyRealtime,
} from "@/lib/realtime-client";
import {
  getOrCreateTabSession,
  SUPPORTED_LANGUAGES,
  updateTabSession,
} from "@/lib/session";
import type {
  AidCategory,
  AidThread,
  ChatMessage,
  CorridorTrend,
  FloodReport,
  TabUserSession,
} from "@/lib/types";

type FeedFilter = "ALL" | "SOS" | "MOTORBIKE_IMPASSABLE" | "MY_CHATS";

const AID_CATEGORY_META: Record<
  AidCategory,
  { label: string; className: string }
> = {
  MEDICAL: {
    label: "Medical",
    className: "bg-rose-100 text-rose-800 border-rose-200",
  },
  FOOD_WATER: {
    label: "Food & Water",
    className: "bg-amber-100 text-amber-900 border-amber-200",
  },
  EVACUATION: {
    label: "Evacuation",
    className: "bg-red-100 text-red-800 border-red-200",
  },
  TRANSLATION: {
    label: "Translation",
    className: "bg-indigo-100 text-indigo-800 border-indigo-200",
  },
};

function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(diffMs) || diffMs < 0) return "Just now";
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function getTrendBadge(trend: CorridorTrend) {
  if (trend === "RISING") {
    return {
      label: "↑ Rising",
      className: "bg-red-600 text-white border-red-700",
      Icon: ArrowUpRight,
    };
  }
  if (trend === "RECEDING") {
    return {
      label: "↓ Receding",
      className: "bg-emerald-100 text-emerald-800 border-emerald-200",
      Icon: ArrowDownRight,
    };
  }
  return {
    label: "→ Stable",
    className: "bg-slate-100 text-slate-700 border-slate-200",
    Icon: ArrowRight,
  };
}

function getDepthPillClasses(report: FloodReport): string {
  const maxCm = report.visionAssessment.maxDepthCm;
  if (report.visionAssessment.passability.boatOnly || maxCm >= 65) {
    return "bg-red-600 text-white";
  }
  if (maxCm >= 35) {
    return "bg-orange-600 text-white";
  }
  if (maxCm >= 18) {
    return "bg-amber-500 text-slate-950";
  }
  return "bg-sky-600 text-white";
}

function getPedestrianStyle(status: "SAFE" | "CAUTION" | "UNSAFE"): {
  label: string;
  className: string;
} {
  if (status === "SAFE") {
    return {
      label: "Walk: Safe",
      className: "bg-emerald-50 text-emerald-800 border-emerald-200",
    };
  }
  if (status === "CAUTION") {
    return {
      label: "Walk: Caution",
      className: "bg-amber-50 text-amber-900 border-amber-200",
    };
  }
  return {
    label: "Walk: Unsafe",
    className: "bg-red-50 text-red-800 border-red-200",
  };
}

function getMotorbikeStyle(status: "PASSABLE" | "STALL_RISK" | "IMPASSABLE"): {
  label: string;
  className: string;
} {
  if (status === "PASSABLE") {
    return {
      label: "Motorbike: Passable",
      className: "bg-emerald-50 text-emerald-800 border-emerald-200",
    };
  }
  if (status === "STALL_RISK") {
    return {
      label: "Motorbike: Stall Risk",
      className: "bg-amber-50 text-amber-900 border-amber-200",
    };
  }
  return {
    label: "Motorbike: Impassable",
    className: "bg-red-50 text-red-800 border-red-200",
  };
}

function getCarStyle(status: "PASSABLE" | "HIGH_RISK" | "IMPASSABLE"): {
  label: string;
  className: string;
} {
  if (status === "PASSABLE") {
    return {
      label: "Car: Passable",
      className: "bg-emerald-50 text-emerald-800 border-emerald-200",
    };
  }
  if (status === "HIGH_RISK") {
    return {
      label: "Car: High Risk",
      className: "bg-amber-50 text-amber-900 border-amber-200",
    };
  }
  return {
    label: "Car: Impassable",
    className: "bg-red-50 text-red-800 border-red-200",
  };
}

function isOpenSos(report: FloodReport): boolean {
  return report.aidRequest.needed && report.aidRequest.status !== "RESOLVED";
}

function isDeepOrHazardous(report: FloodReport): boolean {
  return (
    report.visionAssessment.maxDepthCm >= 45 ||
    report.visionAssessment.passability.boatOnly
  );
}

function isMotorbikeImpassable(report: FloodReport): boolean {
  return (
    report.visionAssessment.passability.motorbike === "IMPASSABLE" ||
    report.visionAssessment.passability.boatOnly
  );
}

function getCombinedAidCategories(report: FloodReport): AidCategory[] {
  const set = new Set<AidCategory>();
  for (const cat of report.aidRequest.categories) {
    set.add(cat);
  }
  if (report.voiceSos?.extractedNeeds) {
    for (const cat of report.voiceSos.extractedNeeds) {
      set.add(cat);
    }
  }
  return Array.from(set);
}

export function NeighborPortal() {
  const { reports, threads, messages, loading } = useFloodlyRealtime();

  const [session, setSession] = useState<TabUserSession | null>(null);
  const [nameInput, setNameInput] = useState("");
  const [editingProfile, setEditingProfile] = useState(false);

  const [filter, setFilter] = useState<FeedFilter>("ALL");
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [optimisticThreads, setOptimisticThreads] = useState<
    Record<string, AidThread>
  >({});

  const [joiningReportId, setJoiningReportId] = useState<string | null>(null);
  const [joinError, setJoinError] = useState<{
    reportId: string;
    message: string;
  } | null>(null);
  const [previewPhoto, setPreviewPhoto] = useState<{
    url: string;
    title: string;
  } | null>(null);
  const [seenIncomingByThread, setSeenIncomingByThread] = useState<
    Record<string, number>
  >({});

  const chatPanelRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Record<string, HTMLElement | null>>({});

  useEffect(() => {
    const tabSession = getOrCreateTabSession("NEIGHBOR");
    setSession(tabSession);
    setNameInput(tabSession.displayName);
  }, []);

  const verifiedReports = useMemo(
    () => reports.filter((r) => r.safetyDecision.verdict !== "BLOCK"),
    [reports]
  );

  // Merge live server threads with any just-created local thread so UI opens instantly
  const allThreads = useMemo(() => {
    const map = new Map<string, AidThread>();
    for (const t of threads) {
      map.set(t.id, t);
    }
    for (const t of Object.values(optimisticThreads)) {
      if (!map.has(t.id)) {
        map.set(t.id, t);
      }
    }
    return Array.from(map.values()).sort(
      (a, b) =>
        new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
  }, [threads, optimisticThreads]);

  const myThreads = useMemo(() => {
    if (!session) return [];
    return allThreads.filter((t) => t.helperId === session.userId);
  }, [allThreads, session]);

  const myThreadByReportId = useMemo(() => {
    const map = new Map<string, AidThread>();
    for (const t of myThreads) {
      map.set(t.reportId, t);
    }
    return map;
  }, [myThreads]);

  const messagesByThread = useMemo(() => {
    const map = new Map<string, ChatMessage[]>();
    for (const m of messages) {
      const list = map.get(m.threadId);
      if (list) {
        list.push(m);
      } else {
        map.set(m.threadId, [m]);
      }
    }
    for (const list of map.values()) {
      list.sort(
        (a, b) =>
          new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      );
    }
    return map;
  }, [messages]);

  const activeThread = useMemo(
    () => myThreads.find((t) => t.id === activeThreadId) ?? null,
    [myThreads, activeThreadId]
  );

  // Keep seen count updated while viewing an active thread
  useEffect(() => {
    if (!activeThreadId || !session) return;
    const threadMsgs = messagesByThread.get(activeThreadId) ?? [];
    const incomingCount = threadMsgs.filter(
      (m) => m.senderId !== session.userId
    ).length;
    setSeenIncomingByThread((prev) => {
      if (prev[activeThreadId] === incomingCount) return prev;
      return { ...prev, [activeThreadId]: incomingCount };
    });
  }, [activeThreadId, messagesByThread, session]);

  function getUnreadCount(threadId: string): number {
    if (!session || threadId === activeThreadId) return 0;
    const threadMsgs = messagesByThread.get(threadId) ?? [];
    const incomingCount = threadMsgs.filter(
      (m) => m.senderId !== session.userId
    ).length;
    const seen = seenIncomingByThread[threadId] ?? 0;
    return Math.max(0, incomingCount - seen);
  }

  const totalUnreadCount = useMemo(
    () => myThreads.reduce((sum, t) => sum + getUnreadCount(t.id), 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [myThreads, messagesByThread, seenIncomingByThread, activeThreadId, session]
  );

  const sortedReports = useMemo(() => {
    return [...verifiedReports].sort((a, b) => {
      const aSos = isOpenSos(a) ? 1 : 0;
      const bSos = isOpenSos(b) ? 1 : 0;
      if (aSos !== bSos) return bSos - aSos;

      const urgencyRank = (r: FloodReport) => {
        if (!isOpenSos(r)) return 0;
        if (r.voiceSos?.urgency === "CRITICAL") return 4;
        if (r.voiceSos?.urgency === "HIGH") return 3;
        if (r.aidRequest.status === "OPEN") return 2;
        return 1;
      };
      const aUrg = urgencyRank(a);
      const bUrg = urgencyRank(b);
      if (aUrg !== bUrg) return bUrg - aUrg;

      const aRising = a.corridorTrend === "RISING" ? 1 : 0;
      const bRising = b.corridorTrend === "RISING" ? 1 : 0;
      if (aRising !== bRising) return bRising - aRising;

      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [verifiedReports]);

  const counts = useMemo(() => {
    const sos = verifiedReports.filter(isOpenSos).length;
    const motorbike = verifiedReports.filter(isMotorbikeImpassable).length;
    const rising = verifiedReports.filter(
      (r) => r.corridorTrend === "RISING"
    ).length;
    return {
      all: verifiedReports.length,
      sos,
      motorbike,
      rising,
      myChats: myThreads.length,
    };
  }, [verifiedReports, myThreads.length]);

  const filteredReports = useMemo(() => {
    if (filter === "SOS") {
      return sortedReports.filter(isOpenSos);
    }
    if (filter === "MOTORBIKE_IMPASSABLE") {
      return sortedReports.filter(isMotorbikeImpassable);
    }
    if (filter === "MY_CHATS") {
      const myReportIds = new Set(myThreads.map((t) => t.reportId));
      return sortedReports.filter((r) => myReportIds.has(r.id));
    }
    return sortedReports;
  }, [filter, sortedReports, myThreads]);

  function handleSaveDisplayName(nextName: string) {
    const trimmed = nextName.trim();
    if (!trimmed) return;
    const updated = updateTabSession("NEIGHBOR", { displayName: trimmed });
    setSession(updated);
    setNameInput(updated.displayName);
    setEditingProfile(false);
  }

  function handleLanguageChange(lang: string) {
    const updated = updateTabSession("NEIGHBOR", { preferredLanguage: lang });
    setSession(updated);
  }

  function handleSelectReportFromMap(report: FloodReport) {
    setSelectedReportId(report.id);
    if (
      filter === "SOS" &&
      !isOpenSos(report)
    ) {
      setFilter("ALL");
    } else if (
      filter === "MOTORBIKE_IMPASSABLE" &&
      !isMotorbikeImpassable(report)
    ) {
      setFilter("ALL");
    } else if (filter === "MY_CHATS" && !myThreadByReportId.has(report.id)) {
      setFilter("ALL");
    }
    setTimeout(() => {
      const el = cardRefs.current[report.id];
      el?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }, 60);
  }

  function openExistingThread(thread: AidThread) {
    setActiveThreadId(thread.id);
    setSelectedReportId(thread.reportId);
    setTimeout(() => {
      chatPanelRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }, 60);
  }

  async function handleConnectAndHelp(report: FloodReport) {
    if (!session) return;
    const existing = myThreadByReportId.get(report.id);
    if (existing) {
      openExistingThread(existing);
      return;
    }

    setJoiningReportId(report.id);
    setJoinError(null);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "join",
          reportId: report.id,
          helperId: session.userId,
          helperName: session.displayName,
          helperLang: session.preferredLanguage,
        }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        thread?: AidThread;
        report?: FloodReport;
        error?: string;
      };

      if (!res.ok || !data.thread) {
        setJoinError({
          reportId: report.id,
          message:
            data.error || "Could not connect right now. Please try again.",
        });
        return;
      }

      const joinedThread = data.thread;
      setOptimisticThreads((prev) => ({
        ...prev,
        [joinedThread.id]: joinedThread,
      }));
      setActiveThreadId(joinedThread.id);
      setSelectedReportId(report.id);

      await syncMutationToFirestoreAndTabs({
        thread: joinedThread,
        report: data.report,
      });

      setTimeout(() => {
        chatPanelRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      }, 80);
    } catch {
      setJoinError({
        reportId: report.id,
        message: "Connection interrupted. Please check your signal and retry.",
      });
    } finally {
      setJoiningReportId(null);
    }
  }

  function playVoiceAudio(url: string) {
    try {
      const audio = new Audio(url);
      void audio.play();
    } catch {
      // ignore audio playback error
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Community Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          {/* Brand + Live Pill */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-sm shrink-0">
                <HandHeart className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-base sm:text-lg font-extrabold tracking-tight text-slate-900">
                    Floodly Neighbour
                  </h1>
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    Live Street Feed
                  </span>
                </div>
                <p className="text-xs text-slate-600 truncate">
                  Local street flood status &amp; open community help
                </p>
              </div>
            </div>

            <Link
              href="/"
              className="md:hidden text-xs font-semibold text-sky-700 hover:text-sky-900 bg-sky-50 border border-sky-200 px-3 py-1.5 rounded-xl shrink-0"
            >
              Report Flood
            </Link>
          </div>

          {/* Neighbour Identity & Language Bar */}
          <div className="flex flex-wrap items-center gap-2">
            {session ? (
              <>
                {editingProfile ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleSaveDisplayName(nameInput);
                    }}
                    className="flex items-center gap-1.5 bg-slate-100 rounded-xl px-2 py-1 border border-slate-300"
                  >
                    <UserRound className="w-4 h-4 text-slate-500 shrink-0" />
                    <input
                      type="text"
                      value={nameInput}
                      onChange={(e) => setNameInput(e.target.value)}
                      maxLength={36}
                      aria-label="Your display name"
                      className="text-xs font-semibold bg-white px-2 py-1 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 w-36 sm:w-44"
                      autoFocus
                    />
                    <button
                      type="submit"
                      className="text-xs font-bold px-2.5 py-1 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setNameInput(session.displayName);
                        setEditingProfile(false);
                      }}
                      className="text-xs text-slate-500 hover:text-slate-800 px-1"
                      aria-label="Cancel name edit"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => setEditingProfile(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 border border-slate-200 text-xs font-semibold text-slate-800 transition"
                    title="Click to change your helper name"
                  >
                    <UserRound className="w-3.5 h-3.5 text-emerald-700" />
                    <span className="max-w-[150px] truncate">
                      {session.displayName}
                    </span>
                    <span className="text-[10px] font-medium text-slate-500 underline">
                      Edit
                    </span>
                  </button>
                )}

                <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-800 shadow-2xs">
                  <Globe className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  <span className="sr-only">Preferred language</span>
                  <select
                    value={session.preferredLanguage}
                    onChange={(e) => handleLanguageChange(e.target.value)}
                    className="bg-transparent text-xs font-semibold text-slate-900 focus:outline-none cursor-pointer pr-1"
                  >
                    {SUPPORTED_LANGUAGES.map((lang) => (
                      <option key={lang} value={lang}>
                        {lang}
                      </option>
                    ))}
                  </select>
                </label>
              </>
            ) : (
              <div className="h-8 w-56 rounded-xl bg-slate-100 animate-pulse" />
            )}

            <Link
              href="/"
              className="hidden md:inline-flex items-center gap-1.5 text-xs font-semibold text-sky-800 hover:text-sky-950 bg-sky-50 hover:bg-sky-100 border border-sky-200 px-3 py-1.5 rounded-xl transition"
            >
              <Droplets className="w-3.5 h-3.5" />
              Report a Flood
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-5 space-y-5">
        {/* Quick Community Summary Strip */}
        <section
          aria-label="Neighbourhood overview"
          className="grid grid-cols-2 sm:grid-cols-4 gap-3"
        >
          <button
            type="button"
            onClick={() => setFilter("SOS")}
            className="text-left p-3.5 rounded-2xl bg-white border border-slate-200 hover:border-red-300 shadow-2xs transition"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-600">
                Needs Help (SOS)
              </span>
              <LifeBuoy className="w-4 h-4 text-red-600" />
            </div>
            <p className="text-2xl font-extrabold text-slate-900 mt-1">
              {counts.sos}
            </p>
            <p className="text-[11px] text-red-700 font-medium">
              {counts.sos > 0 ? "Neighbours awaiting aid" : "No open SOS calls"}
            </p>
          </button>

          <button
            type="button"
            onClick={() => setFilter("ALL")}
            className="text-left p-3.5 rounded-2xl bg-white border border-slate-200 hover:border-sky-300 shadow-2xs transition"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-600">
                Active Streets
              </span>
              <MapPin className="w-4 h-4 text-sky-600" />
            </div>
            <p className="text-2xl font-extrabold text-slate-900 mt-1">
              {counts.all}
            </p>
            <p className="text-[11px] text-slate-500 font-medium">
              {counts.rising > 0
                ? `${counts.rising} rising water alert${counts.rising > 1 ? "s" : ""}`
                : "Verified street updates"}
            </p>
          </button>

          <button
            type="button"
            onClick={() => setFilter("MOTORBIKE_IMPASSABLE")}
            className="text-left p-3.5 rounded-2xl bg-white border border-slate-200 hover:border-orange-300 shadow-2xs transition"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-600">
                Motorbike Blocked
              </span>
              <Bike className="w-4 h-4 text-orange-600" />
            </div>
            <p className="text-2xl font-extrabold text-slate-900 mt-1">
              {counts.motorbike}
            </p>
            <p className="text-[11px] text-orange-700 font-medium">
              Avoid on two wheels
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              setFilter("MY_CHATS");
              if (myThreads.length > 0) {
                openExistingThread(activeThread ?? myThreads[0]);
              }
            }}
            className="text-left p-3.5 rounded-2xl bg-white border border-slate-200 hover:border-emerald-300 shadow-2xs transition"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-600">
                My Active Chats
              </span>
              <MessageCircleHeart className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="flex items-baseline gap-2 mt-1">
              <p className="text-2xl font-extrabold text-slate-900">
                {counts.myChats}
              </p>
              {totalUnreadCount > 0 && (
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-600 text-white">
                  {totalUnreadCount} new
                </span>
              )}
            </div>
            <p className="text-[11px] text-emerald-700 font-medium">
              Auto-translated live chat
            </p>
          </button>
        </section>

        {/* Main 2-Column Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Neighbourhood Map + Filter Pills + Open Help Feed */}
          <div className="lg:col-span-7 space-y-5">
            {/* Live Street Map Card */}
            <section className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Neighbourhood Flood Map
                  </h2>
                  <p className="text-xs text-slate-600">
                    Tap any street pin to check water depth, passability, or offer help.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                  <Shield className="w-3.5 h-3.5" />
                  ~75m block zone · Privacy protected
                </span>
              </div>

              <div className="p-3">
                <FloodGoogleMap
                  reports={verifiedReports}
                  usePreciseCoordinates={false}
                  selectedReportId={selectedReportId}
                  onSelectReport={handleSelectReportFromMap}
                  heightClassName="h-[300px] sm:h-[340px]"
                />
              </div>

              <div className="px-4 pb-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-sky-600" />
                  Shallow (&lt;18cm)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                  Scooter Risk (18–34cm)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-orange-600" />
                  Deep (35–64cm)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-red-600" />
                  Critical / Boat-Only
                </span>
                <span className="inline-flex items-center gap-1 font-bold text-red-700">
                  <span className="px-1.5 py-0.2 rounded-full bg-red-100 text-[10px]">
                    SOS
                  </span>
                  Help Requested
                </span>
              </div>
            </section>

            {/* Filter Pills */}
            <div
              role="tablist"
              aria-label="Filter nearby flood reports"
              className="flex items-center gap-2 overflow-x-auto pb-1"
            >
              {(
                [
                  { id: "ALL", label: "All Nearby", count: counts.all },
                  { id: "SOS", label: "Needs Help (SOS)", count: counts.sos },
                  {
                    id: "MOTORBIKE_IMPASSABLE",
                    label: "Motorbike Impassable",
                    count: counts.motorbike,
                  },
                  {
                    id: "MY_CHATS",
                    label: "My Active Chats",
                    count: counts.myChats,
                  },
                ] as const
              ).map((pill) => {
                const active = filter === pill.id;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setFilter(pill.id)}
                    className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-full text-xs font-bold whitespace-nowrap border transition ${
                      active
                        ? "bg-slate-900 text-white border-slate-900 shadow-xs"
                        : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    <span>{pill.label}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                        active
                          ? "bg-white/20 text-white"
                          : pill.id === "SOS" && pill.count > 0
                          ? "bg-red-100 text-red-700"
                          : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {pill.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Street Reports & Open Help Cards */}
            <section aria-label="Nearby street reports" className="space-y-4">
              {loading && verifiedReports.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-2">
                  <Loader2 className="w-6 h-6 text-emerald-600 animate-spin mx-auto" />
                  <p className="text-sm font-semibold text-slate-700">
                    Loading live street updates...
                  </p>
                </div>
              ) : filteredReports.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3">
                  <div className="w-11 h-11 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-sm font-bold text-slate-900">
                      {filter === "MY_CHATS"
                        ? "You haven't joined any neighbour chats yet"
                        : filter === "SOS"
                        ? "No open help requests right now"
                        : filter === "MOTORBIKE_IMPASSABLE"
                        ? "No streets currently marked impassable for motorbikes"
                        : "All clear on nearby streets"}
                    </h3>
                    <p className="text-xs text-slate-600 max-w-md mx-auto">
                      {filter === "MY_CHATS"
                        ? "Tap \"Connect & Help Neighbour\" on any nearby flood report to offer local updates, supplies, or translation."
                        : "New street flood reports and neighbour help requests will appear here automatically in real time."}
                    </p>
                  </div>
                  {filter !== "ALL" && (
                    <button
                      type="button"
                      onClick={() => setFilter("ALL")}
                      className="inline-flex items-center gap-1.5 text-xs font-bold px-4 py-2 rounded-xl bg-slate-900 text-white hover:bg-slate-800 transition"
                    >
                      View All Nearby Streets
                    </button>
                  )}
                </div>
              ) : (
                filteredReports.map((report) => {
                  const openSos = isOpenSos(report);
                  const deepCaution = isDeepOrHazardous(report);
                  const trend = getTrendBadge(report.corridorTrend);
                  const TrendIcon = trend.Icon;
                  const walkStyle = getPedestrianStyle(
                    report.visionAssessment.passability.pedestrian
                  );
                  const bikeStyle = getMotorbikeStyle(
                    report.visionAssessment.passability.motorbike
                  );
                  const carStyle = getCarStyle(
                    report.visionAssessment.passability.sedan
                  );
                  const aidCategories = getCombinedAidCategories(report);
                  const existingThread = myThreadByReportId.get(report.id);
                  const threadUnread = existingThread
                    ? getUnreadCount(existingThread.id)
                    : 0;
                  const isSelected = selectedReportId === report.id;
                  const isJoining = joiningReportId === report.id;
                  const cardError =
                    joinError?.reportId === report.id
                      ? joinError.message
                      : null;

                  const showLocalTranslation =
                    Boolean(report.voiceSos?.localTranslation) &&
                    report.voiceSos?.localTranslation.trim().toLowerCase() !==
                      report.voiceSos?.englishTranslation.trim().toLowerCase();

                  return (
                    <article
                      key={report.id}
                      ref={(el) => {
                        cardRefs.current[report.id] = el;
                      }}
                      onClick={() => setSelectedReportId(report.id)}
                      className={`bg-white rounded-2xl border transition overflow-hidden ${
                        isSelected
                          ? "border-emerald-500 ring-2 ring-emerald-500/20 shadow-md"
                          : openSos
                          ? "border-red-200 shadow-sm hover:border-red-300"
                          : "border-slate-200 shadow-2xs hover:border-slate-300"
                      }`}
                    >
                      {/* Priority SOS Ribbon */}
                      {openSos && (
                        <div className="px-4 py-2 bg-red-50 border-b border-red-100 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-extrabold uppercase tracking-wide">
                              <LifeBuoy className="w-3 h-3" />
                              Needs Help
                            </span>
                            {report.voiceSos?.urgency && (
                              <span
                                className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full ${
                                  report.voiceSos.urgency === "CRITICAL"
                                    ? "bg-red-900 text-white"
                                    : report.voiceSos.urgency === "HIGH"
                                    ? "bg-orange-600 text-white"
                                    : "bg-amber-200 text-amber-950"
                                }`}
                              >
                                {report.voiceSos.urgency} Priority
                              </span>
                            )}
                            <span className="text-xs font-semibold text-red-900">
                              Reported by {report.reporterName}
                            </span>
                          </div>
                          <span className="text-[11px] font-semibold text-red-800">
                            {report.aidRequest.status === "DISPATCHED"
                              ? "Civil Defence Notified"
                              : report.aidRequest.status === "MATCHED"
                              ? `Helper Connected${
                                  report.aidRequest.matchedHelperName
                                    ? ` (${report.aidRequest.matchedHelperName})`
                                    : ""
                                }`
                              : "Open for Neighbour Help"}
                          </span>
                        </div>
                      )}

                      <div className="p-4 space-y-3.5">
                        {/* Top Row: Thumbnail + Street Info */}
                        <div className="flex flex-col sm:flex-row gap-3.5">
                          {/* Flood Photo Thumbnail */}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (report.imageDataUrl) {
                                setPreviewPhoto({
                                  url: report.imageDataUrl,
                                  title: `${report.publicLocation.streetName} · ${report.visionAssessment.minDepthCm}–${report.visionAssessment.maxDepthCm} cm`,
                                });
                              }
                            }}
                            className="relative w-full sm:w-36 h-44 sm:h-32 rounded-xl overflow-hidden bg-slate-100 border border-slate-200 shrink-0 group text-left"
                            title="Tap to view larger street photo"
                          >
                            {report.imageDataUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={report.imageDataUrl}
                                alt={`Street flood view near ${report.publicLocation.streetName}`}
                                className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                              />
                            ) : (
                              <div className="w-full h-full flex flex-col items-center justify-center text-slate-400">
                                <Droplets className="w-6 h-6" />
                                <span className="text-[10px] mt-1">
                                  Street Photo
                                </span>
                              </div>
                            )}
                            <span
                              className={`absolute bottom-2 left-2 px-2 py-0.5 rounded-lg text-[11px] font-extrabold shadow ${getDepthPillClasses(
                                report
                              )}`}
                            >
                              {report.visionAssessment.minDepthCm}–
                              {report.visionAssessment.maxDepthCm} cm
                            </span>
                          </button>

                          {/* Street Details */}
                          <div className="flex-1 min-w-0 space-y-2">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="min-w-0">
                                <h3 className="text-base font-extrabold text-slate-900 leading-snug">
                                  {report.publicLocation.streetName}
                                </h3>
                                <div className="flex flex-wrap items-center gap-1.5 mt-1 text-xs text-slate-600">
                                  <span className="truncate">
                                    {[
                                      report.publicLocation.neighborhood,
                                      report.publicLocation.city,
                                    ]
                                      .filter(Boolean)
                                      .join(", ")}
                                  </span>
                                  <span>·</span>
                                  <span>{formatRelativeTime(report.createdAt)}</span>
                                </div>
                              </div>

                              <span
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold border shrink-0 ${trend.className}`}
                              >
                                <TrendIcon className="w-3.5 h-3.5" />
                                {trend.label}
                              </span>
                            </div>

                            {/* Privacy & Severity Row */}
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                                <Shield className="w-3 h-3" />
                                ~75m block zone
                              </span>
                              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-800 border border-slate-200">
                                {report.visionAssessment.minDepthCm}–
                                {report.visionAssessment.maxDepthCm} cm ·{" "}
                                {report.visionAssessment.severityLabel}
                              </span>
                              {report.corridorReportCount > 1 && (
                                <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-sky-50 text-sky-800 border border-sky-200">
                                  {report.corridorReportCount} corridor updates
                                </span>
                              )}
                            </div>

                            {/* Passability Badges */}
                            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                              <span
                                className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-1 rounded-lg border ${walkStyle.className}`}
                              >
                                <Footprints className="w-3 h-3" />
                                {walkStyle.label}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-1 rounded-lg border ${bikeStyle.className}`}
                              >
                                <Bike className="w-3 h-3" />
                                {bikeStyle.label}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-1 rounded-lg border ${carStyle.className}`}
                              >
                                <Car className="w-3 h-3" />
                                {carStyle.label}
                              </span>
                              {report.visionAssessment.passability.boatOnly && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-extrabold px-2 py-1 rounded-lg bg-red-600 text-white">
                                  Boat-Only Zone
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Voice SOS Highlight (Stranded Resident / Tourist Multilingual Help) */}
                        {report.voiceSos && (
                          <div className="rounded-xl bg-indigo-50/90 border border-indigo-200 p-3.5 space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wide px-2 py-0.5 rounded-full bg-indigo-600 text-white">
                                  <Globe className="w-3 h-3" />
                                  Voice Help Request
                                </span>
                                <span className="text-xs font-bold text-indigo-950 bg-white px-2.5 py-0.5 rounded-full border border-indigo-200">
                                  Detected: {report.voiceSos.detectedLanguage}
                                </span>
                              </div>
                              {report.voiceSos.ttsAudioDataUrl && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    playVoiceAudio(
                                      report.voiceSos!.ttsAudioDataUrl!
                                    );
                                  }}
                                  className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full bg-white text-indigo-800 border border-indigo-200 hover:bg-indigo-100 transition"
                                >
                                  <Volume2 className="w-3.5 h-3.5" />
                                  Listen
                                </button>
                              )}
                            </div>

                            <div className="space-y-1.5 text-sm text-slate-900">
                              <div>
                                <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-700">
                                  English Summary
                                </p>
                                <p className="font-semibold leading-snug">
                                  &ldquo;{report.voiceSos.englishTranslation}&rdquo;
                                </p>
                              </div>

                              {showLocalTranslation && (
                                <div className="pt-1.5 border-t border-indigo-200/70">
                                  <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-700">
                                    Local Summary (
                                    {report.voiceSos.localLanguageName ||
                                      "Local"}
                                    )
                                  </p>
                                  <p className="text-xs font-medium text-slate-800 leading-snug">
                                    &ldquo;{report.voiceSos.localTranslation}&rdquo;
                                  </p>
                                </div>
                              )}

                              {report.voiceSos.originalTranscript &&
                                report.voiceSos.originalTranscript
                                  .trim()
                                  .toLowerCase() !==
                                  report.voiceSos.englishTranslation
                                    .trim()
                                    .toLowerCase() && (
                                  <p className="text-[11px] text-indigo-900/75 italic pt-0.5">
                                    Original ({report.voiceSos.detectedLanguage}):{" "}
                                    {report.voiceSos.originalTranscript}
                                  </p>
                                )}
                            </div>
                          </div>
                        )}

                        {/* Requested Aid Categories & Resident Notes */}
                        {(aidCategories.length > 0 ||
                          report.aidRequest.notes.trim().length > 0) && (
                          <div className="space-y-2">
                            {aidCategories.length > 0 && (
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-[11px] font-bold text-slate-500 mr-0.5">
                                  Needs:
                                </span>
                                {aidCategories.map((cat) => {
                                  const meta = AID_CATEGORY_META[cat];
                                  return (
                                    <span
                                      key={cat}
                                      className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${meta.className}`}
                                    >
                                      {meta.label}
                                    </span>
                                  );
                                })}
                              </div>
                            )}

                            {report.aidRequest.notes.trim().length > 0 && (
                              <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200/80 rounded-xl px-3 py-2">
                                <span className="font-semibold text-slate-900">
                                  Resident note:
                                </span>{" "}
                                {report.aidRequest.notes}
                              </p>
                            )}
                          </div>
                        )}

                        {/* Street Hazards */}
                        {report.visionAssessment.hazards.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-900">
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                              Hazards:
                            </span>
                            {report.visionAssessment.hazards.map((hazard) => (
                              <span
                                key={hazard}
                                className="text-[11px] font-medium px-2 py-0.5 rounded-lg bg-amber-50 text-amber-950 border border-amber-200"
                              >
                                {hazard}
                              </span>
                            ))}
                          </div>
                        )}

                        {/* Calm Deep / Hazardous Water Caution Banner */}
                        {deepCaution && (
                          <div className="rounded-xl bg-amber-50 border border-amber-300 px-3.5 py-2.5 flex items-start gap-2.5 text-amber-950">
                            <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                            <div className="text-xs leading-relaxed">
                              <p className="font-semibold">
                                Deep / hazardous water on this street—coordinate
                                remote translation, same-building upper-floor
                                aid, or high-ground handoff only; leave water
                                rescue to Civil Defence.
                              </p>
                              {report.regionalBrief?.emergencyNumber && (
                                <p className="text-[11px] text-amber-800 mt-0.5 font-medium">
                                  Local rescue:{" "}
                                  {report.regionalBrief.agencyName} (
                                  {report.regionalBrief.emergencyNumber})
                                </p>
                              )}
                            </div>
                          </div>
                        )}

                        {cardError && (
                          <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-800 font-medium">
                            {cardError}
                          </div>
                        )}

                        {/* Action Footer: 1-Tap Open Neighbour Connection */}
                        <div className="pt-1 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100">
                          <div className="text-[11px] text-slate-500">
                            {report.preferredLanguage && (
                              <span>
                                Resident language:{" "}
                                <strong className="text-slate-700">
                                  {report.preferredLanguage}
                                </strong>
                              </span>
                            )}
                          </div>

                          <button
                            type="button"
                            disabled={isJoining || !session}
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleConnectAndHelp(report);
                            }}
                            className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition shadow-2xs disabled:opacity-50 ${
                              existingThread
                                ? "bg-slate-900 hover:bg-slate-800 text-white"
                                : openSos
                                ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                                : "bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-300"
                            }`}
                          >
                            {isJoining ? (
                              <>
                                <Loader2 className="w-4 h-4 animate-spin" />
                                Connecting...
                              </>
                            ) : existingThread ? (
                              <>
                                <MessageCircleHeart className="w-4 h-4" />
                                Open Active Chat
                                {threadUnread > 0 && (
                                  <span className="px-1.5 py-0.5 rounded-full bg-emerald-500 text-white text-[10px] font-extrabold">
                                    {threadUnread}
                                  </span>
                                )}
                              </>
                            ) : (
                              <>
                                <HandHeart className="w-4 h-4" />
                                {report.voiceSos ||
                                aidCategories.includes("TRANSLATION")
                                  ? "Connect & Help Neighbour · Translate"
                                  : "Connect & Help Neighbour"}
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })
              )}
            </section>
          </div>

          {/* Right Column: Active Neighbour Chats Switcher + Protected Chat */}
          <aside
            ref={chatPanelRef}
            className="lg:col-span-5 lg:sticky lg:top-20 space-y-4"
          >
            {/* Active Chats Switcher */}
            <section className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <MessageCircleHeart className="w-4 h-4 text-emerald-600" />
                  <h2 className="text-sm font-bold text-slate-900">
                    My Active Neighbour Chats
                  </h2>
                </div>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                  {myThreads.length}
                </span>
              </div>

              {myThreads.length === 0 ? (
                <div className="p-5 text-center space-y-2">
                  <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <p className="text-xs font-bold text-slate-800">
                    Ready to lend a hand
                  </p>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Tap{" "}
                    <strong className="text-slate-900">
                      Connect &amp; Help Neighbour
                    </strong>{" "}
                    on any street card to open a protected, auto-translated chat
                    for safe handoffs, dry supplies, or translation.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100 max-h-[240px] overflow-y-auto">
                  {myThreads.map((thread) => {
                    const threadMsgs = messagesByThread.get(thread.id) ?? [];
                    const lastMsg =
                      threadMsgs.length > 0
                        ? threadMsgs[threadMsgs.length - 1]
                        : null;
                    const unread = getUnreadCount(thread.id);
                    const isCurrent = activeThread?.id === thread.id;

                    return (
                      <button
                        key={thread.id}
                        type="button"
                        onClick={() => openExistingThread(thread)}
                        className={`w-full text-left px-4 py-3 transition flex items-start justify-between gap-3 ${
                          isCurrent
                            ? "bg-emerald-50/80 border-l-4 border-l-emerald-600"
                            : "hover:bg-slate-50"
                        }`}
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-extrabold text-slate-900 truncate">
                              {thread.residentName}
                            </span>
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 shrink-0">
                              {thread.residentLang} ↔ {thread.helperLang}
                            </span>
                          </div>
                          <p className="text-[11px] font-medium text-slate-600 truncate">
                            {thread.streetSummary}
                          </p>
                          <p className="text-xs text-slate-500 truncate">
                            {lastMsg
                              ? lastMsg.senderId === session?.userId
                                ? `You: ${lastMsg.originalText}`
                                : `${lastMsg.senderName}: ${lastMsg.translatedText}`
                              : "Connected — send a message to coordinate"}
                          </p>
                        </div>

                        <div className="flex flex-col items-end gap-1 shrink-0">
                          <span className="text-[10px] text-slate-400">
                            {formatRelativeTime(
                              lastMsg?.createdAt ?? thread.updatedAt
                            )}
                          </span>
                          {unread > 0 ? (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-extrabold">
                              {unread} new
                            </span>
                          ) : (
                            <span className="text-[10px] font-semibold text-emerald-700">
                              {threadMsgs.length} msg
                              {threadMsgs.length === 1 ? "" : "s"}
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Live Protected Chat Component */}
            {activeThread && session ? (
              <ProtectedAidChat
                thread={activeThread}
                messages={messages}
                session={session}
                onClose={() => setActiveThreadId(null)}
              />
            ) : myThreads.length > 0 ? (
              <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-6 text-center space-y-1.5">
                <p className="text-xs font-bold text-slate-800">
                  Select a neighbour above to resume chatting
                </p>
                <p className="text-xs text-slate-500">
                  Your messages and voice notes translate automatically in real
                  time.
                </p>
              </div>
            ) : null}

            {/* Community Safety Promise Card */}
            <div className="rounded-2xl bg-emerald-950 text-emerald-50 p-4 space-y-1.5">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-emerald-300 shrink-0" />
                <h3 className="text-xs font-extrabold uppercase tracking-wide text-emerald-200">
                  Safe Community Guidelines
                </h3>
              </div>
              <p className="text-xs text-emerald-100/90 leading-relaxed">
                Keep help dry and safe: meet on high ground, share upper-floor
                or lobby supplies, and help translate for tourists or elderly
                neighbours. Never enter moving floodwater or request fees.
              </p>
            </div>
          </aside>
        </div>
      </main>

      {/* Lightbox Photo Modal */}
      {previewPhoto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Street flood photo preview"
          onClick={() => setPreviewPhoto(null)}
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl overflow-hidden max-w-2xl w-full shadow-2xl border border-slate-200"
          >
            <div className="px-4 py-3 flex items-center justify-between border-b border-slate-100">
              <p className="text-sm font-bold text-slate-900 truncate">
                {previewPhoto.title}
              </p>
              <button
                type="button"
                onClick={() => setPreviewPhoto(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                aria-label="Close photo preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-slate-950 max-h-[75vh] flex items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewPhoto.url}
                alt={previewPhoto.title}
                className="max-h-[75vh] w-auto object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
