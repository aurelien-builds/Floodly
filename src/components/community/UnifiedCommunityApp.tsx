"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Bike,
  Camera,
  Car,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Droplets,
  ExternalLink,
  FileText,
  Footprints,
  Globe,
  HeartHandshake,
  LifeBuoy,
  Loader2,
  LocateFixed,
  MapPin,
  MessageCircle,
  Mic,
  PhoneCall,
  Play,
  Plus,
  Ruler,
  Share2,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Ship,
  Sparkles,
  Square,
  Trash2,
  UserRound,
  Volume2,
  X,
} from "lucide-react";
import { FloodGoogleMap } from "@/components/FloodGoogleMap";
import { ProtectedAidChat } from "@/components/ProtectedAidChat";
import { SocialFloodCardModal } from "@/components/resident/SocialFloodCardModal";
import {
  syncMutationToFirestoreAndTabs,
  useFloodlyRealtime,
} from "@/lib/realtime-client";
import {
  DEMO_SCENARIOS,
  type DemoScenario,
  type DemoScenarioLang,
} from "@/lib/demo-scenarios";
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
  LowConfidenceDepthTap,
  PersonaRole,
  TabUserSession,
  UploadSafetyDecision,
} from "@/lib/types";

export type CommunityTab = "report" | "status" | "map" | "help" | "chats";
type FeedFilter = "SOS" | "ALL" | "MOTORBIKE_IMPASSABLE";

export interface UnifiedCommunityAppProps {
  defaultTab?: CommunityTab;
}

const DEFAULT_COORDS = { lat: 13.7295, lng: 100.5785 };
const DEFAULT_STREET = "Soi Sukhumvit 39";

const AID_CATEGORY_OPTIONS: Array<{
  id: AidCategory;
  label: string;
  className: string;
}> = [
  {
    id: "MEDICAL",
    label: "Medical",
    className: "bg-rose-100 text-rose-800 border-rose-200",
  },
  {
    id: "FOOD_WATER",
    label: "Food & Water",
    className: "bg-amber-100 text-amber-900 border-amber-200",
  },
  {
    id: "EVACUATION",
    label: "Evacuation",
    className: "bg-red-100 text-red-800 border-red-200",
  },
  {
    id: "TRANSLATION",
    label: "Translation",
    className: "bg-indigo-100 text-indigo-800 border-indigo-200",
  },
];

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

const ANCHOR_TAP_OPTIONS: Array<{
  id: LowConfidenceDepthTap;
  title: string;
  sub: string;
}> = [
  { id: "ANKLE", title: "Ankle", sub: "~12 cm" },
  { id: "SCOOTER", title: "Scooter Board", sub: "~28 cm" },
  { id: "KNEE", title: "Knee / Step", sub: "~45 cm" },
  { id: "WAIST_PLUS", title: "Waist+", sub: ">75 cm" },
];

function getShortLangCode(lang: string): string {
  const lower = lang.toLowerCase();
  if (lower.startsWith("english")) return "EN";
  if (lower.includes("melayu")) return "MS";
  if (lower.includes("indonesia")) return "ID";
  if (lower.includes("mandarin") || lower.includes("中文")) return "ZH";
  if (lower.includes("tamil") || lower.includes("தமிழ்")) return "TA";
  if (lower.includes("thai") || lower.includes("ไทย")) return "TH";
  if (lower.includes("viet")) return "VI";
  if (lower.includes("tagalog")) return "TL";
  if (lower.includes("japan") || lower.includes("日本")) return "JA";
  if (lower.includes("korean") || lower.includes("한국")) return "KO";
  if (lower.includes("fran")) return "FR";
  if (lower.includes("espa") || lower.includes("span")) return "ES";
  return lang.slice(0, 2).toUpperCase();
}

function extractPrimaryDialNumber(raw: string): string {
  const firstSegment = raw.split("/")[0] || raw;
  const cleaned = firstSegment.replace(/[^0-9+*#]/g, "");
  return cleaned || "995";
}

function formatSeconds(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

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

function resizeImageFileToJpegDataUrl(
  file: File,
  maxWidth = 1280,
  quality = 0.82
): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const targetWidth = Math.max(1, Math.round(img.width * scale));
        const targetHeight = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = targetWidth;
        canvas.height = targetHeight;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          throw new Error("Canvas context unavailable");
        }
        ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
        const compressed = canvas.toDataURL("image/jpeg", quality);
        URL.revokeObjectURL(objectUrl);
        resolve(compressed);
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === "string") {
          resolve(reader.result);
        } else {
          reject(new Error("Could not read image"));
        }
      };
      reader.onerror = () => reject(new Error("Could not read image"));
      reader.readAsDataURL(file);
    };
    img.src = objectUrl;
  });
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

function getWalkBadge(status: "SAFE" | "CAUTION" | "UNSAFE") {
  if (status === "SAFE") {
    return {
      short: "Walk OK",
      full: "Safe to Walk",
      className: "bg-emerald-50 text-emerald-800 border-emerald-200",
    };
  }
  if (status === "CAUTION") {
    return {
      short: "Walk Care",
      full: "Walk w/ Caution",
      className: "bg-amber-50 text-amber-900 border-amber-200",
    };
  }
  return {
    short: "No Walk",
    full: "Unsafe to Walk",
    className: "bg-red-50 text-red-800 border-red-200",
  };
}

function getScooterBadge(status: "PASSABLE" | "STALL_RISK" | "IMPASSABLE") {
  if (status === "PASSABLE") {
    return {
      short: "Scooter OK",
      full: "Passable",
      className: "bg-emerald-50 text-emerald-800 border-emerald-200",
    };
  }
  if (status === "STALL_RISK") {
    return {
      short: "Stall Risk",
      full: "Stall Risk",
      className: "bg-amber-50 text-amber-900 border-amber-200",
    };
  }
  return {
    short: "No Scooter",
    full: "Impassable",
    className: "bg-red-50 text-red-800 border-red-200",
  };
}

function getCarBadge(status: "PASSABLE" | "HIGH_RISK" | "IMPASSABLE") {
  if (status === "PASSABLE") {
    return {
      short: "Car OK",
      full: "Passable",
      className: "bg-emerald-50 text-emerald-800 border-emerald-200",
    };
  }
  if (status === "HIGH_RISK") {
    return {
      short: "Car Risk",
      full: "High Risk",
      className: "bg-amber-50 text-amber-900 border-amber-200",
    };
  }
  return {
    short: "No Car",
    full: "Impassable",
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

function isScooterBlocked(report: FloodReport): boolean {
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

export function UnifiedCommunityApp({
  defaultTab = "report",
}: UnifiedCommunityAppProps) {
  const sessionRole: PersonaRole =
    defaultTab === "help" ? "NEIGHBOR" : "RESIDENT";

  const { reports, threads, messages, loading } = useFloodlyRealtime();

  // Navigation & identity state
  const [activeTab, setActiveTab] = useState<CommunityTab>(defaultTab);
  const [session, setSession] = useState<TabUserSession | null>(null);
  const [editingProfile, setEditingProfile] = useState(false);
  const [nameInput, setNameInput] = useState("");

  // Tab 1 (Report) state
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [resizingImage, setResizingImage] = useState(false);
  const [coords, setCoords] = useState<{ lat: number; lng: number }>(
    DEFAULT_COORDS
  );
  const [gpsStatus, setGpsStatus] = useState<
    "idle" | "locating" | "locked" | "pinned" | "fallback"
  >("idle");
  const [streetName, setStreetName] = useState(DEFAULT_STREET);
  const [city, setCity] = useState("");
  const [showNotesField, setShowNotesField] = useState(false);
  const [notes, setNotes] = useState("");
  const [preAidNeeded, setPreAidNeeded] = useState(false);
  const [preAidCategories, setPreAidCategories] = useState<AidCategory[]>([]);
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [audioDataUrl, setAudioDataUrl] = useState<string | null>(null);
  const [micError, setMicError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [blockedDecision, setBlockedDecision] =
    useState<UploadSafetyDecision | null>(null);
  const [demoPickerOpen, setDemoPickerOpen] = useState(false);
  const [demoLangFilter, setDemoLangFilter] = useState<
    "ALL" | DemoScenarioLang
  >("ALL");
  const [loadingDemoId, setLoadingDemoId] = useState<string | null>(null);
  const [loadedDemoScenario, setLoadedDemoScenario] =
    useState<DemoScenario | null>(null);

  // Tab 2 (My Status) state
  const [activeReportId, setActiveReportId] = useState<string | null>(null);
  const [localReportFallback, setLocalReportFallback] =
    useState<FloodReport | null>(null);
  const [tappingAnchor, setTappingAnchor] =
    useState<LowConfidenceDepthTap | null>(null);
  const [updatingAid, setUpdatingAid] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showHotlineSheet, setShowHotlineSheet] = useState(false);
  const [copiedBrief, setCopiedBrief] = useState(false);
  const [dangerExpanded, setDangerExpanded] = useState(false);

  // Tab 3 (Map) & Tab 4 (Help Nearby) state
  const [pickingOnMap, setPickingOnMap] = useState(false);
  const [selectedMapReportId, setSelectedMapReportId] = useState<string | null>(
    null
  );
  const [feedFilter, setFeedFilter] = useState<FeedFilter>("ALL");
  const [joiningReportId, setJoiningReportId] = useState<string | null>(null);
  const [joinError, setJoinError] = useState<{
    reportId: string;
    message: string;
  } | null>(null);
  const [previewPhoto, setPreviewPhoto] = useState<{
    url: string;
    title: string;
  } | null>(null);

  // Tab 5 (Chats) state
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [optimisticThreads, setOptimisticThreads] = useState<
    Record<string, AidThread>
  >({});
  const [seenIncomingByThread, setSeenIncomingByThread] = useState<
    Record<string, number>
  >({});

  // Shared Audio Playback
  const [playingAudioKey, setPlayingAudioKey] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Hydrate tab/slot session (keep Bangkok demo city center until user taps GPS or Pin)
  useEffect(() => {
    const tabSession = getOrCreateTabSession(sessionRole);
    setSession(tabSession);
    setNameInput(tabSession.displayName);
    setCity("Bangkok");
    setGpsStatus("pinned");
  }, [sessionRole]);

  // Cleanup timers, mic stream, and audio playback
  useEffect(() => {
    return () => {
      if (recordTimerRef.current) clearInterval(recordTimerRef.current);
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      audioRef.current?.pause();
      audioRef.current = null;
    };
  }, []);

  const verifiedReports = useMemo(
    () => reports.filter((r) => r.safetyDecision.verdict !== "BLOCK"),
    [reports]
  );

  // Reports authored by this user
  const myReports = useMemo(() => {
    if (!session) return [];
    return verifiedReports.filter((r) => r.reporterId === session.userId);
  }, [verifiedReports, session]);

  const activeReport = useMemo<FloodReport | null>(() => {
    if (activeReportId) {
      const liveMatch = verifiedReports.find((r) => r.id === activeReportId);
      if (liveMatch) return liveMatch;
      if (localReportFallback && localReportFallback.id === activeReportId) {
        return localReportFallback;
      }
    }
    if (myReports.length > 0) return myReports[0];
    return null;
  }, [activeReportId, verifiedReports, localReportFallback, myReports]);

  // Merge server threads + just-joined optimistic threads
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

  // Unified inbox: BOTH threads where user is requester ("Getting Help") AND helper ("Helping Neighbour")
  const unifiedThreads = useMemo(() => {
    if (!session) return [];
    const myReportIds = new Set(myReports.map((r) => r.id));
    if (activeReport) myReportIds.add(activeReport.id);

    return allThreads.filter(
      (t) =>
        t.id.startsWith("thr-seed-") ||
        t.residentId === session.userId ||
        t.helperId === session.userId ||
        myReportIds.has(t.reportId)
    );
  }, [allThreads, session, myReports, activeReport]);

  const myHelperThreadByReportId = useMemo(() => {
    const map = new Map<string, AidThread>();
    if (!session) return map;
    for (const t of unifiedThreads) {
      if (t.helperId === session.userId) {
        map.set(t.reportId, t);
      }
    }
    return map;
  }, [unifiedThreads, session]);

  const myRequesterThreadForActiveReport = useMemo(() => {
    if (!activeReport) return null;
    return (
      unifiedThreads.find((t) => t.reportId === activeReport.id) ?? null
    );
  }, [unifiedThreads, activeReport]);

  const activeThread = useMemo(() => {
    if (unifiedThreads.length === 0) return null;
    return (
      unifiedThreads.find((t) => t.id === activeThreadId) ?? unifiedThreads[0]
    );
  }, [unifiedThreads, activeThreadId]);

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

  // Mark incoming messages seen when actively viewing a thread in Chats tab
  useEffect(() => {
    if (activeTab !== "chats" || !activeThread || !session) return;
    const threadMsgs = messagesByThread.get(activeThread.id) ?? [];
    const incomingCount = threadMsgs.filter(
      (m) => m.senderId !== session.userId
    ).length;
    setSeenIncomingByThread((prev) => {
      if (prev[activeThread.id] === incomingCount) return prev;
      return { ...prev, [activeThread.id]: incomingCount };
    });
  }, [activeTab, activeThread, messagesByThread, session]);

  function getUnreadCount(threadId: string): number {
    if (!session) return 0;
    if (activeTab === "chats" && activeThread?.id === threadId) return 0;
    const threadMsgs = messagesByThread.get(threadId) ?? [];
    const incomingCount = threadMsgs.filter(
      (m) => m.senderId !== session.userId
    ).length;
    const seen = seenIncomingByThread[threadId] ?? 0;
    return Math.max(0, incomingCount - seen);
  }

  const totalUnreadCount = useMemo(
    () => unifiedThreads.reduce((sum, t) => sum + getUnreadCount(t.id), 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      unifiedThreads,
      messagesByThread,
      seenIncomingByThread,
      activeThread,
      activeTab,
      session,
    ]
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

  const feedCounts = useMemo(() => {
    const sosAll = verifiedReports.filter(isOpenSos).length;
    const sosOthers = verifiedReports.filter(
      (r) => isOpenSos(r) && (!session || r.reporterId !== session.userId)
    ).length;
    return {
      sos: sosAll,
      sosBadge: sosOthers > 0 ? sosOthers : sosAll,
      all: verifiedReports.length,
      scooterBlocked: verifiedReports.filter(isScooterBlocked).length,
    };
  }, [verifiedReports, session]);

  const filteredReports = useMemo(() => {
    if (feedFilter === "SOS") {
      return sortedReports.filter(isOpenSos);
    }
    if (feedFilter === "MOTORBIKE_IMPASSABLE") {
      return sortedReports.filter(isScooterBlocked);
    }
    return sortedReports;
  }, [feedFilter, sortedReports]);

  const selectedMapReport = useMemo(
    () => verifiedReports.find((r) => r.id === selectedMapReportId) ?? null,
    [verifiedReports, selectedMapReportId]
  );

  const hasDangerWarning = Boolean(
    activeReport &&
      (activeReport.safetyDecision.verdict === "ALLOW_WITH_WARNING" ||
        activeReport.safetyDecision.reporterDangerWarning)
  );

  // Profile handlers
  function handleSaveDisplayName(nextName: string) {
    const trimmed = nextName.trim();
    if (!trimmed) return;
    const updated = updateTabSession(sessionRole, { displayName: trimmed });
    setSession(updated);
    setNameInput(updated.displayName);
    setEditingProfile(false);
  }

  function handleLanguageChange(lang: string) {
    const updated = updateTabSession(sessionRole, { preferredLanguage: lang });
    setSession(updated);
  }

  // Audio playback helper
  function toggleAudioPlayback(key: string, url: string) {
    try {
      if (playingAudioKey === key && audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
        setPlayingAudioKey(null);
        return;
      }
      audioRef.current?.pause();
      const audio = new Audio(url);
      audioRef.current = audio;
      setPlayingAudioKey(key);
      audio.onended = () => {
        setPlayingAudioKey((curr) => (curr === key ? null : curr));
      };
      audio.onerror = () => {
        setPlayingAudioKey((curr) => (curr === key ? null : curr));
      };
      void audio.play();
    } catch {
      setPlayingAudioKey(null);
    }
  }

  // Intake photo, GPS & voice handlers
  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setResizingImage(true);
    setSubmitError(null);
    setBlockedDecision(null);
    try {
      const resized = await resizeImageFileToJpegDataUrl(file, 1280, 0.82);
      setImageDataUrl(resized);
    } catch {
      setSubmitError("Could not process photo. Please pick another image.");
    } finally {
      setResizingImage(false);
    }
  }

  function handleDetectGps() {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setGpsStatus("fallback");
      return;
    }
    setGpsStatus("locating");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: Number(pos.coords.latitude.toFixed(5)),
          lng: Number(pos.coords.longitude.toFixed(5)),
        });
        setGpsStatus("locked");
      },
      () => {
        setGpsStatus("fallback");
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }

  function handleMapPickLocation(nextCoords: { lat: number; lng: number }) {
    setCoords({
      lat: Number(nextCoords.lat.toFixed(5)),
      lng: Number(nextCoords.lng.toFixed(5)),
    });
    setGpsStatus("pinned");
  }

  async function startVoiceSosRecording() {
    setMicError(null);
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setMicError("Microphone not supported on this browser.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
        const blob = new Blob(audioChunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });
        const reader = new FileReader();
        reader.onloadend = () => {
          if (typeof reader.result === "string") {
            setAudioDataUrl(reader.result);
          }
        };
        reader.readAsDataURL(blob);
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      setRecordSeconds(0);
      if (recordTimerRef.current) clearInterval(recordTimerRef.current);
      recordTimerRef.current = setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setMicError("Microphone permission denied or unavailable.");
    }
  }

  function stopVoiceSosRecording() {
    if (recordTimerRef.current) {
      clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  }

  function togglePreAidCategory(cat: AidCategory) {
    setPreAidCategories((prev) => {
      const exists = prev.includes(cat);
      const next = exists ? prev.filter((c) => c !== cat) : [...prev, cat];
      if (next.length > 0) setPreAidNeeded(true);
      return next;
    });
  }

  async function handleLoadDemoScenario(scenario: DemoScenario) {
    if (loadingDemoId) return;
    setLoadingDemoId(scenario.id);
    setSubmitError(null);
    setBlockedDecision(null);
    try {
      const [imgRes, audRes] = await Promise.all([
        fetch(scenario.imagePath),
        fetch(scenario.audioPath),
      ]);
      if (!imgRes.ok || !audRes.ok) {
        throw new Error("Could not load demo scenario media.");
      }

      const [imgBlob, audBlob] = await Promise.all([
        imgRes.blob(),
        audRes.blob(),
      ]);

      const imgFile = new File([imgBlob], `${scenario.id}.png`, {
        type: imgBlob.type || "image/png",
      });
      const compressedImg = await resizeImageFileToJpegDataUrl(
        imgFile,
        1280,
        0.82
      );

      const audioBase64DataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          if (typeof reader.result === "string") resolve(reader.result);
          else reject(new Error("Could not read demo audio"));
        };
        reader.onerror = () => reject(new Error("Could not read demo audio"));
        reader.readAsDataURL(audBlob);
      });

      setImageDataUrl(compressedImg);
      setAudioDataUrl(audioBase64DataUrl);
      setStreetName(scenario.streetName);
      setCity(scenario.city);
      setCoords({ lat: scenario.lat, lng: scenario.lng });
      setGpsStatus("pinned");
      setPreAidNeeded(true);
      setPreAidCategories(scenario.aidCategories);
      setLoadedDemoScenario(scenario);
      setDemoPickerOpen(false);

      // Match session language to the demo scenario speaker
      const updated = updateTabSession(sessionRole, {
        preferredLanguage: scenario.preferredLanguage,
      });
      setSession(updated);
    } catch {
      setSubmitError("Could not load demo scenario assets. Please try again.");
    } finally {
      setLoadingDemoId(null);
    }
  }

  async function handleSubmitFloodReport(e: React.FormEvent) {
    e.preventDefault();
    if (!session || !imageDataUrl || submitting) return;

    if (isRecording) {
      stopVoiceSosRecording();
    }

    setSubmitting(true);
    setSubmitError(null);
    setBlockedDecision(null);

    try {
      const res = await fetch("/api/intake", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reporterId: session.userId,
          reporterName: session.displayName,
          preferredLanguage: session.preferredLanguage,
          lat: coords.lat,
          lng: coords.lng,
          streetName: streetName.trim() || DEFAULT_STREET,
          city: city.trim() || undefined,
          imageDataUrl,
          audioDataUrl,
          notes: notes.trim() || undefined,
          aidNeeded: preAidNeeded || preAidCategories.length > 0,
          aidCategories: preAidCategories,
        }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        blocked?: boolean;
        safetyDecision?: UploadSafetyDecision;
        report?: FloodReport;
        trace?: unknown;
        error?: string;
      };

      if (!res.ok) {
        setSubmitError(
          data.error || "Could not analyze photo right now. Please try again."
        );
        return;
      }

      if (data.blocked && data.safetyDecision) {
        setBlockedDecision(data.safetyDecision);
        await syncMutationToFirestoreAndTabs({
          trace: data.trace as never,
        });
        return;
      }

      if (data.report) {
        setLocalReportFallback(data.report);
        setActiveReportId(data.report.id);
        setSelectedMapReportId(data.report.id);

        // Reset draft inputs for future reports
        setImageDataUrl(null);
        setAudioDataUrl(null);
        setNotes("");
        setPreAidNeeded(false);
        setPreAidCategories([]);
        setLoadedDemoScenario(null);
        if (fileInputRef.current) fileInputRef.current.value = "";

        // Auto-jump to My Status tab immediately!
        setActiveTab("status");

        await syncMutationToFirestoreAndTabs({
          report: data.report,
          trace: data.trace as never,
        });
      }
    } catch {
      setSubmitError("Connection interrupted. Please check signal and retry.");
    } finally {
      setSubmitting(false);
    }
  }

  // Post-upload anchor tap calibration
  async function handleAnchorTap(anchorTap: LowConfidenceDepthTap) {
    if (!activeReport || tappingAnchor) return;
    setTappingAnchor(anchorTap);
    try {
      const res = await fetch("/api/intake", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reportId: activeReport.id,
          anchorTap,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        report?: FloodReport;
        trace?: unknown;
      };
      if (res.ok && data.report) {
        setLocalReportFallback(data.report);
        await syncMutationToFirestoreAndTabs({
          report: data.report,
          trace: data.trace as never,
        });
      }
    } finally {
      setTappingAnchor(null);
    }
  }

  // Post-upload aid request toggle
  async function handleUpdateReportAid(
    nextNeeded: boolean,
    nextCategories: AidCategory[]
  ) {
    if (!activeReport || updatingAid) return;
    setUpdatingAid(true);
    try {
      const res = await fetch("/api/intake", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reportId: activeReport.id,
          aidNeeded: nextNeeded,
          aidCategories: nextCategories,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        report?: FloodReport;
        trace?: unknown;
      };
      if (res.ok && data.report) {
        setLocalReportFallback(data.report);
        await syncMutationToFirestoreAndTabs({
          report: data.report,
          trace: data.trace as never,
        });
      }
    } finally {
      setUpdatingAid(false);
    }
  }

  function handleToggleActiveReportCategory(cat: AidCategory) {
    if (!activeReport) return;
    const current = activeReport.aidRequest.categories;
    const exists = current.includes(cat);
    const next = exists
      ? current.filter((c) => c !== cat)
      : [...current, cat];
    void handleUpdateReportAid(next.length > 0, next);
  }

  async function handleCopyHotlineBrief() {
    if (!activeReport?.regionalBrief?.formattedBriefText) return;
    try {
      await navigator.clipboard.writeText(
        activeReport.regionalBrief.formattedBriefText
      );
      setCopiedBrief(true);
      setTimeout(() => setCopiedBrief(false), 2200);
    } catch {
      // ignore clipboard errors
    }
  }

  // Connect & Help another neighbour -> jumps straight to Chats tab
  async function handleConnectAndHelp(report: FloodReport) {
    if (!session) return;
    if (report.reporterId === session.userId) {
      setActiveReportId(report.id);
      setActiveTab("status");
      return;
    }

    const existing = myHelperThreadByReportId.get(report.id);
    if (existing) {
      setActiveThreadId(existing.id);
      setSelectedMapReportId(report.id);
      setActiveTab("chats");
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
      setSelectedMapReportId(report.id);
      setActiveTab("chats");

      await syncMutationToFirestoreAndTabs({
        thread: joinedThread,
        report: data.report,
      });
    } catch {
      setJoinError({
        reportId: report.id,
        message: "Connection interrupted. Please check your signal and retry.",
      });
    } finally {
      setJoiningReportId(null);
    }
  }

  const chatBadgeCount =
    totalUnreadCount > 0 ? totalUnreadCount : unifiedThreads.length;

  return (
    <div className="h-dvh w-full bg-slate-100 overflow-hidden">
      <div className="relative max-w-md mx-auto h-dvh flex flex-col overflow-hidden bg-slate-50 shadow-sm sm:border-x sm:border-slate-200/80 text-slate-900">
        {/* 1. Compact Sticky Top Header (~52px) */}
        <header className="h-[52px] shrink-0 bg-white border-b border-slate-200 px-3 flex items-center justify-between gap-2 z-30">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-600 to-emerald-600 text-white flex items-center justify-center shadow-2xs shrink-0">
              <Droplets className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex items-center gap-1.5">
              <h1 className="text-sm font-extrabold tracking-tight text-slate-900 truncate">
                Floodly
              </h1>
              <span className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Live
              </span>
            </div>
          </div>

          {session ? (
            <button
              type="button"
              onClick={() => setEditingProfile((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border text-[11px] font-semibold transition shrink-0 max-w-[190px] ${
                editingProfile
                  ? "bg-sky-50 border-sky-400 text-sky-900"
                  : "bg-slate-100 hover:bg-slate-200/70 border-slate-200 text-slate-800"
              }`}
              title="Tap to edit your name and language"
              aria-expanded={editingProfile}
            >
              <UserRound className="w-3.5 h-3.5 text-sky-700 shrink-0" />
              <span className="truncate">{session.displayName}</span>
              <span className="px-1.5 py-0.5 rounded-full bg-white text-sky-800 border border-sky-200 text-[10px] font-extrabold shrink-0">
                {getShortLangCode(session.preferredLanguage)}
              </span>
              <ChevronDown
                className={`w-3 h-3 text-slate-500 shrink-0 transition-transform ${
                  editingProfile ? "rotate-180" : ""
                }`}
              />
            </button>
          ) : (
            <div className="h-7 w-28 rounded-full bg-slate-100 animate-pulse shrink-0" />
          )}
        </header>

        {/* Editable User Name & Preferred Language Popover */}
        {editingProfile && session && (
          <div className="absolute top-[52px] inset-x-0 z-30 bg-white border-b border-slate-200 shadow-lg p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                Your Name &amp; Auto-Translation Language
              </span>
              <button
                type="button"
                onClick={() => {
                  setNameInput(session.displayName);
                  setEditingProfile(false);
                }}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                aria-label="Close profile editor"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSaveDisplayName(nameInput);
              }}
              className="flex items-center gap-1.5"
            >
              <input
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                maxLength={36}
                placeholder="Your display name"
                aria-label="Your display name"
                className="flex-1 min-w-0 text-xs font-semibold bg-slate-50 px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-500"
                autoFocus
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 text-xs font-bold px-3 py-2 rounded-xl bg-sky-600 text-white hover:bg-sky-700 shrink-0"
              >
                <Check className="w-3.5 h-3.5" />
                Save
              </button>
            </form>

            <label className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-800">
              <Globe className="w-4 h-4 text-sky-700 shrink-0" />
              <span className="text-slate-500 shrink-0">Language:</span>
              <select
                value={session.preferredLanguage}
                onChange={(e) => handleLanguageChange(e.target.value)}
                className="flex-1 min-w-0 bg-transparent text-xs font-bold text-slate-900 focus:outline-none cursor-pointer"
              >
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}

        {/* Sticky Red Life-Safety Strip when user's active report has reporterDangerWarning */}
        {hasDangerWarning && activeReport && (
          <div className="shrink-0 bg-red-600 text-white px-3 py-2 z-20 border-b border-red-700">
            <button
              type="button"
              onClick={() => setDangerExpanded((v) => !v)}
              className="w-full flex items-center justify-between gap-2 text-left"
            >
              <div className="flex items-center gap-2 min-w-0">
                <ShieldAlert className="w-4 h-4 shrink-0 text-red-100" />
                <span className="text-xs font-extrabold truncate">
                  Life-Safety Alert: Move to higher ground now
                </span>
              </div>
              {dangerExpanded ? (
                <ChevronUp className="w-4 h-4 shrink-0 text-red-100" />
              ) : (
                <ChevronDown className="w-4 h-4 shrink-0 text-red-100" />
              )}
            </button>
            {dangerExpanded && (
              <div className="mt-1.5 pt-1.5 border-t border-red-500/70 text-[11px] text-red-50 space-y-1.5">
                <p className="leading-snug font-medium">
                  {activeReport.safetyDecision.reporterDangerWarning ||
                    "Hazardous flood conditions detected. Step away from moving water, electrical fixtures, and drains immediately."}
                </p>
                {activeReport.regionalBrief?.emergencyNumber && (
                  <a
                    href={`tel:${extractPrimaryDialNumber(
                      activeReport.regionalBrief.emergencyNumber
                    )}`}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white text-red-700 font-extrabold text-[11px]"
                  >
                    <PhoneCall className="w-3.5 h-3.5" />
                    Call {activeReport.regionalBrief.agencyName} (
                    {activeReport.regionalBrief.emergencyNumber})
                  </a>
                )}
              </div>
            )}
          </div>
        )}

        {/* 2. Focused Middle Viewport */}
        <main className="flex-1 min-h-0 relative overflow-hidden">
          {/* TAB 1: REPORT */}
          {activeTab === "report" && (
            <div className="h-full overflow-y-auto px-3 py-3 space-y-3">
              {/* Calm Safety Shield Rejection Notice */}
              {blockedDecision && (
                <div className="rounded-2xl bg-amber-50 border border-amber-300 p-3 flex items-start gap-2.5">
                  <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-extrabold text-amber-950">
                        Photo Not Published — Safety Shield
                      </p>
                      <button
                        type="button"
                        onClick={() => setBlockedDecision(null)}
                        className="text-amber-700 hover:text-amber-950"
                        aria-label="Dismiss notice"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <p className="text-[11px] text-amber-900 leading-snug">
                      {blockedDecision.reason}
                    </p>
                  </div>
                </div>
              )}

              {/* 1-Tap Demo Scenario Loader (15 linked photo + stressed audio presets) */}
              <div className="bg-white rounded-2xl border border-indigo-200/90 shadow-2xs overflow-hidden">
                <button
                  type="button"
                  onClick={() => setDemoPickerOpen((v) => !v)}
                  className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 bg-gradient-to-r from-indigo-50/90 via-sky-50/60 to-white hover:from-indigo-100/80 transition text-left"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-6 h-6 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0">
                      <Sparkles className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-slate-900 truncate">
                        {loadedDemoScenario
                          ? `Loaded: ${loadedDemoScenario.title}`
                          : "Load Demo Scenario (15 Photo + Audio)"}
                      </p>
                      <p className="text-[10px] text-slate-500 truncate">
                        {loadedDemoScenario
                          ? `${loadedDemoScenario.lang} • ${loadedDemoScenario.depthLabel} • ${loadedDemoScenario.city} — tap to switch`
                          : "5 Thai • 7 English • 3 French stressed SOS presets"}
                      </p>
                    </div>
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 text-indigo-600 shrink-0 transition-transform ${
                      demoPickerOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>

                {demoPickerOpen && (
                  <div className="p-2.5 border-t border-indigo-100 space-y-2 bg-slate-50/60">
                    {/* Language Filter Pills */}
                    <div className="flex items-center gap-1 flex-wrap">
                      {(
                        [
                          { id: "ALL", label: "All (15)" },
                          { id: "TH", label: "Thai (5)" },
                          { id: "EN", label: "English (7)" },
                          { id: "FR", label: "French (3)" },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setDemoLangFilter(tab.id)}
                          className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold border transition ${
                            demoLangFilter === tab.id
                              ? "bg-indigo-600 text-white border-indigo-600"
                              : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>

                    {/* Scenario Cards */}
                    <div className="max-h-64 overflow-y-auto space-y-1.5 pr-0.5">
                      {DEMO_SCENARIOS.filter(
                        (s) =>
                          demoLangFilter === "ALL" || s.lang === demoLangFilter
                      ).map((scenario) => {
                        const isLoaded = loadedDemoScenario?.id === scenario.id;
                        const isLoadingThis = loadingDemoId === scenario.id;
                        const previewKey = `demo-preview-${scenario.id}`;
                        const isPlayingThis = playingAudioKey === previewKey;
                        return (
                          <div
                            key={scenario.id}
                            className={`flex items-center gap-2 p-2 rounded-xl border bg-white transition ${
                              isLoaded
                                ? "border-indigo-400 ring-1 ring-indigo-200"
                                : "border-slate-200 hover:border-indigo-300"
                            }`}
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={scenario.imagePath}
                              alt={scenario.title}
                              className="w-12 h-12 rounded-lg object-cover shrink-0 border border-slate-200"
                            />
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-1 flex-wrap">
                                <span className="px-1.5 py-0.5 rounded bg-slate-900 text-white text-[9px] font-extrabold">
                                  {scenario.lang}
                                </span>
                                <span className="px-1.5 py-0.5 rounded bg-sky-100 text-sky-900 text-[9px] font-bold">
                                  {scenario.depthLabel}
                                </span>
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                                    scenario.needType === "MEDICAL"
                                      ? "bg-rose-100 text-rose-800"
                                      : "bg-amber-100 text-amber-900"
                                  }`}
                                >
                                  {scenario.needType === "MEDICAL"
                                    ? "Medical"
                                    : "Food/Water"}
                                </span>
                              </div>
                              <p className="text-[11px] font-extrabold text-slate-900 truncate mt-0.5">
                                {scenario.title}
                              </p>
                              <p className="text-[10px] text-slate-500 truncate">
                                {scenario.summary}
                              </p>
                            </div>
                            <div className="flex flex-col items-end gap-1 shrink-0">
                              <button
                                type="button"
                                disabled={Boolean(loadingDemoId)}
                                onClick={() =>
                                  void handleLoadDemoScenario(scenario)
                                }
                                className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-[10px] font-extrabold inline-flex items-center gap-1"
                              >
                                {isLoadingThis ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : isLoaded ? (
                                  <Check className="w-3 h-3" />
                                ) : null}
                                {isLoaded ? "Loaded" : "Load"}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  toggleAudioPlayback(
                                    previewKey,
                                    scenario.audioPath
                                  )
                                }
                                className={`px-2 py-0.5 rounded-lg border text-[10px] font-bold inline-flex items-center gap-1 ${
                                  isPlayingThis
                                    ? "bg-red-50 border-red-300 text-red-700"
                                    : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
                                }`}
                                title="Preview SOS audio"
                              >
                                {isPlayingThis ? (
                                  <>
                                    <Square className="w-2.5 h-2.5 fill-current" />
                                    Stop
                                  </>
                                ) : (
                                  <>
                                    <Play className="w-2.5 h-2.5 fill-current" />
                                    Play
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <form
                onSubmit={(e) => void handleSubmitFloodReport(e)}
                className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-3.5 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-extrabold text-slate-900">
                      Snap Street Flood &amp; Alert
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      Check depth, passability &amp; reach nearby help in seconds
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-bold shrink-0">
                    <ShieldCheck className="w-3 h-3" />
                    ~75m Privacy
                  </span>
                </div>

                {/* Photo Dropzone / Preview */}
                <div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handleFileChange(e)}
                    className="hidden"
                    id="floodly-photo-input"
                  />

                  {imageDataUrl ? (
                    <div className="relative rounded-2xl overflow-hidden border border-slate-200 bg-slate-950 h-44">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={imageDataUrl}
                        alt="Selected street flood preview"
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute top-2 right-2 flex items-center gap-1.5">
                        <label
                          htmlFor="floodly-photo-input"
                          className="cursor-pointer px-2.5 py-1 rounded-full bg-slate-950/80 text-white text-[11px] font-bold backdrop-blur hover:bg-slate-900"
                        >
                          Retake
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            setImageDataUrl(null);
                            if (fileInputRef.current)
                              fileInputRef.current.value = "";
                          }}
                          className="p-1.5 rounded-full bg-slate-950/80 text-white hover:bg-red-600"
                          aria-label="Remove photo"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <label
                      htmlFor="floodly-photo-input"
                      className="cursor-pointer flex flex-col items-center justify-center gap-2 h-36 rounded-2xl border-2 border-dashed border-sky-300 bg-sky-50/50 hover:bg-sky-50 transition text-center px-4"
                    >
                      {resizingImage ? (
                        <>
                          <Loader2 className="w-7 h-7 text-sky-600 animate-spin" />
                          <span className="text-xs font-bold text-slate-700">
                            Optimizing photo...
                          </span>
                        </>
                      ) : (
                        <>
                          <div className="w-11 h-11 rounded-2xl bg-sky-600 text-white flex items-center justify-center shadow-sm">
                            <Camera className="w-5 h-5" />
                          </div>
                          <div>
                            <p className="text-xs font-extrabold text-slate-900">
                              Tap to Snap or Upload Street Photo
                            </p>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              Include kerbs, scooters, wheels, or steps for depth
                              check
                            </p>
                          </div>
                        </>
                      )}
                    </label>
                  )}
                </div>

                {/* 1-Tap Voice SOS Mic Pill */}
                <div className="rounded-xl bg-indigo-50/70 border border-indigo-200/80 p-2.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <button
                        type="button"
                        onClick={
                          isRecording
                            ? stopVoiceSosRecording
                            : () => void startVoiceSosRecording()
                        }
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-extrabold transition shrink-0 ${
                          isRecording
                            ? "bg-red-600 text-white animate-pulse"
                            : "bg-indigo-600 hover:bg-indigo-700 text-white"
                        }`}
                      >
                        {isRecording ? (
                          <>
                            <Square className="w-3.5 h-3.5 fill-current" />
                            Stop ({formatSeconds(recordSeconds)})
                          </>
                        ) : (
                          <>
                            <Mic className="w-3.5 h-3.5" />
                            Voice SOS (Any Language)
                          </>
                        )}
                      </button>
                      {!isRecording && !audioDataUrl && (
                        <span className="text-[11px] text-indigo-900/80 truncate">
                          Speak for instant translation
                        </span>
                      )}
                    </div>

                    {audioDataUrl && !isRecording && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            toggleAudioPlayback("draft-voice-sos", audioDataUrl)
                          }
                          className={`inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded-full border transition ${
                            playingAudioKey === "draft-voice-sos"
                              ? "bg-red-100 text-red-800 border-red-200"
                              : "bg-emerald-100 text-emerald-800 border-emerald-200 hover:bg-emerald-200"
                          }`}
                          title="Play attached voice SOS"
                        >
                          {playingAudioKey === "draft-voice-sos" ? (
                            <>
                              <Square className="w-2.5 h-2.5 fill-current" />
                              Stop
                            </>
                          ) : (
                            <>
                              <Play className="w-2.5 h-2.5 fill-current" />
                              Voice Ready
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setAudioDataUrl(null)}
                          className="p-1 rounded-lg text-slate-500 hover:text-red-600"
                          aria-label="Remove voice recording"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                  {micError && (
                    <p className="text-[11px] font-medium text-red-700">
                      {micError}
                    </p>
                  )}
                </div>

                {/* Street Name + GPS / Pin on Map */}
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5">
                    <div className="relative flex-1 min-w-0">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={streetName}
                        onChange={(e) => setStreetName(e.target.value)}
                        placeholder={DEFAULT_STREET}
                        aria-label="Street or area name"
                        className="w-full pl-8 pr-2.5 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleDetectGps}
                      className={`px-2.5 py-2 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1 shrink-0 transition ${
                        gpsStatus === "locked"
                          ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                          : "bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-700"
                      }`}
                      title="Detect current GPS location"
                    >
                      <LocateFixed
                        className={`w-3.5 h-3.5 ${
                          gpsStatus === "locating" ? "animate-spin" : ""
                        }`}
                      />
                      GPS
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPickingOnMap(true);
                        setActiveTab("map");
                      }}
                      className={`px-2.5 py-2 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1 shrink-0 transition ${
                        gpsStatus === "pinned"
                          ? "bg-sky-50 border-sky-300 text-sky-800"
                          : "bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-700"
                      }`}
                      title="Drop pin on street map"
                    >
                      <MapPin className="w-3.5 h-3.5" />
                      Pin
                    </button>
                  </div>

                  {/* Optional Short Note Toggle */}
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-500">
                      {gpsStatus === "locked"
                        ? `GPS locked (${coords.lat.toFixed(3)}, ${coords.lng.toFixed(3)})`
                        : gpsStatus === "pinned"
                        ? `Pinned on map (${coords.lat.toFixed(3)}, ${coords.lng.toFixed(3)})`
                        : "Public map pins are automatically fuzzed ~75m"}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowNotesField((v) => !v)}
                      className="font-bold text-sky-700 hover:text-sky-900 shrink-0"
                    >
                      {showNotesField ? "Hide note" : "+ Add note"}
                    </button>
                  </div>

                  {showNotesField && (
                    <div className="space-y-1.5">
                      <input
                        type="text"
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        placeholder="City / District (optional)"
                        className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500"
                      />
                      <textarea
                        rows={2}
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Optional note (e.g. stranded on 2nd floor, need drinking water)..."
                        className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500 resize-none"
                      />
                    </div>
                  )}
                </div>

                {/* Optional Need Help Category Chips */}
                <div className="space-y-1.5 pt-1 border-t border-slate-100">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-700">
                      Need neighbour help right now? (Optional)
                    </span>
                    {preAidNeeded && (
                      <button
                        type="button"
                        onClick={() => {
                          setPreAidNeeded(false);
                          setPreAidCategories([]);
                        }}
                        className="text-[10px] font-bold text-slate-500 hover:text-slate-800"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {AID_CATEGORY_OPTIONS.map((opt) => {
                      const active = preAidCategories.includes(opt.id);
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => togglePreAidCategory(opt.id)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${
                            active
                              ? "bg-red-600 text-white border-red-600 shadow-2xs"
                              : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                          }`}
                        >
                          {active ? "✓ " : "+ "}
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {submitError && (
                  <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-800 font-medium">
                    {submitError}
                  </div>
                )}

                {/* Primary CTA */}
                <button
                  type="submit"
                  disabled={!imageDataUrl || submitting || !session}
                  className="w-full py-3 px-4 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-sm font-extrabold shadow-sm inline-flex items-center justify-center gap-2 transition"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Checking Street Depth &amp; Safety...
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-4 h-4" />
                      Analyze Street Flood
                    </>
                  )}
                </button>
              </form>

              {/* Quick shortcut if user already has an active report */}
              {activeReport && (
                <button
                  type="button"
                  onClick={() => setActiveTab("status")}
                  className="w-full bg-white rounded-2xl border border-slate-200 px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:border-sky-300 transition"
                >
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-sky-700">
                      Your Latest Street Assessment
                    </p>
                    <p className="text-xs font-extrabold text-slate-900 truncate">
                      {activeReport.publicLocation.streetName} ·{" "}
                      {activeReport.visionAssessment.minDepthCm}–
                      {activeReport.visionAssessment.maxDepthCm} cm
                    </p>
                  </div>
                  <span className="text-xs font-bold text-sky-700 shrink-0">
                    View →
                  </span>
                </button>
              )}
            </div>
          )}

          {/* TAB 2: MY STATUS */}
          {activeTab === "status" && (
            <div className="h-full overflow-y-auto px-3 py-3 space-y-3">
              {!activeReport ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-7 text-center space-y-3 mt-4">
                  <div className="w-12 h-12 rounded-2xl bg-sky-50 border border-sky-200 text-sky-700 flex items-center justify-center mx-auto">
                    <Droplets className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <h2 className="text-sm font-extrabold text-slate-900">
                      No street assessment yet
                    </h2>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Snap a street flood photo in the <strong>Report</strong>{" "}
                      tab to check water depth, motorbike &amp; car passability,
                      and share a verified flood card.
                    </p>
                  </div>
                  <div className="flex items-center justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setActiveTab("report")}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold"
                    >
                      <Camera className="w-4 h-4" />
                      Report Street Flood
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab("help")}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 text-xs font-bold"
                    >
                      <HeartHandshake className="w-4 h-4" />
                      Help Nearby
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {/* Multiple own reports selector */}
                  {myReports.length > 1 && (
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                      {myReports.map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => setActiveReportId(r.id)}
                          className={`px-3 py-1.5 rounded-full text-[11px] font-bold whitespace-nowrap border shrink-0 ${
                            activeReport.id === r.id
                              ? "bg-slate-900 text-white border-slate-900"
                              : "bg-white text-slate-700 border-slate-200"
                          }`}
                        >
                          {r.publicLocation.streetName} (
                          {r.visionAssessment.maxDepthCm}cm)
                        </button>
                      ))}
                    </div>
                  )}

                  {/* 1-Tap Low-Confidence Depth Check */}
                  {activeReport.visionAssessment.needsUserAnchorTap && (
                    <div className="rounded-2xl bg-amber-50 border border-amber-300 p-3 space-y-2">
                      <div className="flex items-center gap-1.5">
                        <Ruler className="w-4 h-4 text-amber-700 shrink-0" />
                        <p className="text-xs font-extrabold text-amber-950">
                          Quick 1-Tap Depth Check
                        </p>
                      </div>
                      <p className="text-[11px] text-amber-900">
                        Help sharpen this street&apos;s water depth by tapping
                        what the water reaches:
                      </p>
                      <div className="grid grid-cols-2 gap-1.5">
                        {ANCHOR_TAP_OPTIONS.map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            disabled={tappingAnchor !== null}
                            onClick={() => void handleAnchorTap(opt.id)}
                            className="p-2 rounded-xl bg-white hover:bg-amber-100 border border-amber-300 text-left transition disabled:opacity-50"
                          >
                            <div className="text-xs font-extrabold text-slate-900 flex items-center justify-between">
                              <span>{opt.title}</span>
                              {tappingAnchor === opt.id && (
                                <Loader2 className="w-3 h-3 animate-spin text-amber-700" />
                              )}
                            </div>
                            <div className="text-[10px] font-semibold text-amber-800">
                              {opt.sub}
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* SEA Street Passability Card */}
                  {(() => {
                    const trend = getTrendBadge(activeReport.corridorTrend);
                    const TrendIcon = trend.Icon;
                    const walk = getWalkBadge(
                      activeReport.visionAssessment.passability.pedestrian
                    );
                    const scooter = getScooterBadge(
                      activeReport.visionAssessment.passability.motorbike
                    );
                    const car = getCarBadge(
                      activeReport.visionAssessment.passability.sedan
                    );

                    return (
                      <section className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
                        {/* Street Photo Banner */}
                        <div className="relative h-36 bg-slate-900">
                          {activeReport.imageDataUrl && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={activeReport.imageDataUrl}
                              alt={activeReport.publicLocation.streetName}
                              className="w-full h-full object-cover"
                            />
                          )}
                          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/25 to-transparent" />
                          <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-950/70 text-emerald-300 text-[10px] font-bold backdrop-blur">
                              <ShieldCheck className="w-3 h-3" />
                              Verified Street Assessment
                            </span>
                            <span
                              className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${trend.className}`}
                            >
                              <TrendIcon className="w-3 h-3" />
                              {trend.label}
                            </span>
                          </div>
                          <div className="absolute bottom-2.5 left-3 right-3 flex items-end justify-between gap-2 text-white">
                            <div className="min-w-0">
                              <p className="text-[10px] text-sky-200 font-semibold">
                                ~75m Privacy Zone ·{" "}
                                {formatRelativeTime(activeReport.updatedAt)}
                              </p>
                              <h2 className="text-sm font-extrabold truncate">
                                {activeReport.publicLocation.streetName}
                              </h2>
                            </div>
                            <div className="text-right shrink-0 bg-slate-950/80 border border-white/15 rounded-xl px-2.5 py-1 backdrop-blur">
                              <div className="text-base font-black leading-none">
                                {activeReport.visionAssessment.minDepthCm}–
                                {activeReport.visionAssessment.maxDepthCm}
                                <span className="text-[10px] font-bold text-sky-300 ml-0.5">
                                  cm
                                </span>
                              </div>
                              <div className="text-[10px] text-slate-300 font-medium mt-0.5">
                                {activeReport.visionAssessment.severityLabel}
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="p-3 space-y-3">
                          {/* Passability Visual Tiles */}
                          <div className="grid grid-cols-3 gap-2">
                            <div
                              className={`rounded-xl border p-2 text-center ${walk.className}`}
                            >
                              <Footprints className="w-4 h-4 mx-auto" />
                              <div className="text-[10px] font-semibold opacity-80 mt-0.5">
                                Walk
                              </div>
                              <div className="text-[11px] font-extrabold leading-tight mt-0.5">
                                {walk.full}
                              </div>
                            </div>

                            <div
                              className={`rounded-xl border p-2 text-center ${scooter.className}`}
                            >
                              <Bike className="w-4 h-4 mx-auto" />
                              <div className="text-[10px] font-semibold opacity-80 mt-0.5">
                                Motorbike
                              </div>
                              <div className="text-[11px] font-extrabold leading-tight mt-0.5">
                                {scooter.full}
                              </div>
                            </div>

                            <div
                              className={`rounded-xl border p-2 text-center ${car.className}`}
                            >
                              <Car className="w-4 h-4 mx-auto" />
                              <div className="text-[10px] font-semibold opacity-80 mt-0.5">
                                Car
                              </div>
                              <div className="text-[11px] font-extrabold leading-tight mt-0.5">
                                {car.full}
                              </div>
                            </div>
                          </div>

                          {activeReport.visionAssessment.passability
                            .boatOnly && (
                            <div className="rounded-xl bg-red-600 text-white px-3 py-2 text-xs font-extrabold flex items-center justify-center gap-1.5">
                              <Ship className="w-4 h-4 shrink-0" />
                              Deep Water — Boat / Rescue Vehicle Only
                            </div>
                          )}

                          {/* Anchors & Hazards */}
                          {activeReport.visionAssessment.anchorsDetected
                            .length > 0 && (
                            <div className="space-y-1">
                              <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                                Street Depth Reference Points
                              </p>
                              <div className="flex flex-wrap gap-1">
                                {activeReport.visionAssessment.anchorsDetected.map(
                                  (a) => (
                                    <span
                                      key={a}
                                      className="text-[11px] font-medium px-2 py-0.5 rounded-lg bg-slate-100 text-slate-800 border border-slate-200"
                                    >
                                      {a}
                                    </span>
                                  )
                                )}
                              </div>
                            </div>
                          )}

                          {activeReport.visionAssessment.hazards.length > 0 && (
                            <div className="rounded-xl bg-amber-50 border border-amber-200 p-2.5 space-y-1">
                              <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-amber-950">
                                <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                Observed Street Hazards
                              </div>
                              <div className="flex flex-wrap gap-1">
                                {activeReport.visionAssessment.hazards.map(
                                  (h) => (
                                    <span
                                      key={h}
                                      className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-white text-amber-950 border border-amber-200"
                                    >
                                      {h}
                                    </span>
                                  )
                                )}
                              </div>
                            </div>
                          )}

                          {activeReport.visionAssessment.residentSafetyBullets
                            .length > 0 && (
                            <ul className="space-y-1 text-xs text-slate-700">
                              {activeReport.visionAssessment.residentSafetyBullets.map(
                                (b) => (
                                  <li
                                    key={b}
                                    className="flex items-start gap-1.5 leading-snug"
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                                    <span>{b}</span>
                                  </li>
                                )
                              )}
                            </ul>
                          )}
                        </div>
                      </section>
                    );
                  })()}

                  {/* Multilingual Voice SOS & Native Audio Guidance */}
                  {activeReport.voiceSos && (
                    <section className="rounded-2xl bg-indigo-50 border border-indigo-200 p-3 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="px-2 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-extrabold uppercase">
                            Voice SOS
                          </span>
                          <span className="text-xs font-bold text-indigo-950 truncate">
                            {activeReport.voiceSos.detectedLanguage}
                          </span>
                        </div>
                        {activeReport.voiceSos.ttsAudioDataUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              toggleAudioPlayback(
                                `status-${activeReport.id}`,
                                activeReport.voiceSos!.ttsAudioDataUrl!
                              )
                            }
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-extrabold border transition shrink-0 ${
                              playingAudioKey === `status-${activeReport.id}`
                                ? "bg-indigo-600 text-white border-indigo-600"
                                : "bg-white text-indigo-800 border-indigo-200 hover:bg-indigo-100"
                            }`}
                          >
                            {playingAudioKey === `status-${activeReport.id}` ? (
                              <>
                                <Square className="w-3 h-3 fill-current" />
                                Stop Audio
                              </>
                            ) : (
                              <>
                                <Volume2 className="w-3.5 h-3.5" />
                                Play Spoken Guidance
                              </>
                            )}
                          </button>
                        )}
                      </div>

                      <p className="text-xs font-semibold text-slate-900 leading-snug">
                        &ldquo;{activeReport.voiceSos.englishTranslation}&rdquo;
                      </p>

                      {activeReport.voiceSos.spokenGuidanceNative && (
                        <div className="rounded-xl bg-white/90 border border-indigo-200/80 px-2.5 py-2 text-xs text-indigo-950">
                          <span className="text-[10px] font-bold uppercase tracking-wide text-indigo-600 block">
                            Safety Guidance ({activeReport.voiceSos.detectedLanguage})
                          </span>
                          <p className="font-medium leading-snug mt-0.5">
                            {activeReport.voiceSos.spokenGuidanceNative}
                          </p>
                        </div>
                      )}
                    </section>
                  )}

                  {/* Share Flood Card & Official Hotline Brief Action Bar */}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setShowShareModal(true)}
                      className="py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-2xs transition"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      Share Flood Card
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowHotlineSheet(true)}
                      className="py-2.5 px-3 rounded-xl bg-white hover:bg-slate-50 text-slate-900 border border-slate-200 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-2xs transition"
                    >
                      <FileText className="w-3.5 h-3.5 text-sky-600" />
                      Official Hotline
                    </button>
                  </div>

                  {/* 1-Tap "I Need Help" Toggles */}
                  <section className="bg-white rounded-2xl border border-slate-200 p-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <LifeBuoy className="w-4 h-4 text-red-600 shrink-0" />
                        <h3 className="text-xs font-extrabold text-slate-900">
                          I Need Neighbour Help
                        </h3>
                      </div>
                      <span
                        className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full border ${
                          activeReport.aidRequest.status === "MATCHED"
                            ? "bg-emerald-100 text-emerald-800 border-emerald-200"
                            : activeReport.aidRequest.status === "DISPATCHED"
                            ? "bg-purple-100 text-purple-800 border-purple-200"
                            : activeReport.aidRequest.needed
                            ? "bg-amber-100 text-amber-900 border-amber-200"
                            : "bg-slate-100 text-slate-600 border-slate-200"
                        }`}
                      >
                        {activeReport.aidRequest.status === "MATCHED"
                          ? `Connected${
                              activeReport.aidRequest.matchedHelperName
                                ? ` · ${activeReport.aidRequest.matchedHelperName}`
                                : ""
                            }`
                          : activeReport.aidRequest.status === "DISPATCHED"
                          ? "Rescue Dispatched"
                          : activeReport.aidRequest.needed
                          ? "Live to Neighbours"
                          : "Off"}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {AID_CATEGORY_OPTIONS.map((opt) => {
                        const active =
                          activeReport.aidRequest.categories.includes(opt.id);
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            disabled={updatingAid}
                            onClick={() =>
                              handleToggleActiveReportCategory(opt.id)
                            }
                            className={`px-2.5 py-1.5 rounded-full text-[11px] font-bold border transition disabled:opacity-50 ${
                              active
                                ? "bg-red-600 text-white border-red-600 shadow-2xs"
                                : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                            }`}
                          >
                            {active ? "✓ " : "+ "}
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>

                    {myRequesterThreadForActiveReport && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveThreadId(myRequesterThreadForActiveReport.id);
                          setActiveTab("chats");
                        }}
                        className="w-full py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        Open Chat with{" "}
                        {myRequesterThreadForActiveReport.helperName}
                      </button>
                    )}
                  </section>

                  {/* Snap New Photo Link */}
                  <button
                    type="button"
                    onClick={() => setActiveTab("report")}
                    className="w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-700 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Snap Another Street Report
                  </button>
                </>
              )}
            </div>
          )}

          {/* TAB 3: STREET MAP */}
          {activeTab === "map" && (
            <div className="h-full w-full relative overflow-hidden bg-slate-100">
              <div className="h-full w-full [&>div]:rounded-none [&>div]:border-0">
                <FloodGoogleMap
                  reports={verifiedReports}
                  usePreciseCoordinates={false}
                  userCenter={coords}
                  selectedReportId={selectedMapReportId}
                  onSelectReport={(r) => setSelectedMapReportId(r.id)}
                  onPickLocation={
                    pickingOnMap ? handleMapPickLocation : undefined
                  }
                  heightClassName="h-full"
                />
              </div>

              {/* Top Floating Controls */}
              <div className="absolute top-2.5 inset-x-2.5 z-10 pointer-events-none flex items-center justify-between gap-2">
                {pickingOnMap ? (
                  <div className="pointer-events-auto w-full bg-sky-600 text-white rounded-2xl shadow-lg px-3 py-2 flex items-center justify-between gap-2">
                    <div className="text-xs font-bold leading-tight">
                      Tap anywhere on map to place your report pin
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setPickingOnMap(false);
                        setActiveTab("report");
                      }}
                      className="px-3 py-1 rounded-xl bg-white text-sky-800 text-xs font-extrabold shrink-0"
                    >
                      Confirm Pin
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="pointer-events-auto inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-white/95 backdrop-blur border border-slate-200 shadow-sm text-[11px] font-bold text-slate-800">
                      <Shield className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>~75m zones · {verifiedReports.length} streets</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPickingOnMap(true)}
                      className="pointer-events-auto inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-white/95 backdrop-blur border border-slate-200 shadow-sm text-[11px] font-bold text-sky-700 hover:bg-sky-50"
                    >
                      <LocateFixed className="w-3.5 h-3.5" />
                      Set Pin
                    </button>
                  </>
                )}
              </div>

              {/* Floating Bottom Pin Sheet */}
              {!pickingOnMap && selectedMapReport ? (
                <div className="absolute bottom-3 inset-x-3 z-20 bg-white rounded-2xl border border-slate-200 shadow-xl p-3 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {selectedMapReport.reporterId === session?.userId && (
                          <span className="px-1.5 py-0.5 rounded-full bg-sky-100 text-sky-800 border border-sky-200 text-[10px] font-extrabold">
                            Your Report
                          </span>
                        )}
                        {isOpenSos(selectedMapReport) && (
                          <span className="px-1.5 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-extrabold uppercase">
                            SOS
                          </span>
                        )}
                        <h2 className="text-sm font-extrabold text-slate-900 truncate">
                          {selectedMapReport.publicLocation.streetName}
                        </h2>
                      </div>
                      <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-extrabold ${getDepthPillClasses(
                            selectedMapReport
                          )}`}
                        >
                          {selectedMapReport.visionAssessment.minDepthCm}–
                          {selectedMapReport.visionAssessment.maxDepthCm} cm
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                            getTrendBadge(selectedMapReport.corridorTrend)
                              .className
                          }`}
                        >
                          {getTrendBadge(selectedMapReport.corridorTrend).label}
                        </span>
                        <span className="text-[11px] text-slate-500 font-medium">
                          {formatRelativeTime(selectedMapReport.createdAt)}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setSelectedMapReportId(null)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 shrink-0"
                      aria-label="Close pin details"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {(() => {
                    const needs = getCombinedAidCategories(selectedMapReport);
                    const deep = isDeepOrHazardous(selectedMapReport);
                    const isMine =
                      selectedMapReport.reporterId === session?.userId;
                    const existingHelperThread =
                      myHelperThreadByReportId.get(selectedMapReport.id);

                    return (
                      <>
                        {needs.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1">
                            {needs.map((cat) => (
                              <span
                                key={cat}
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${AID_CATEGORY_META[cat].className}`}
                              >
                                {AID_CATEGORY_META[cat].label}
                              </span>
                            ))}
                          </div>
                        )}
                        {selectedMapReport.voiceSos && (
                          <p className="text-[11px] font-semibold text-indigo-950 bg-indigo-50 border border-indigo-200 rounded-xl px-2.5 py-1.5 line-clamp-2">
                            {selectedMapReport.voiceSos.detectedLanguage}:
                            &ldquo;{selectedMapReport.voiceSos.englishTranslation}
                            &rdquo;
                          </p>
                        )}
                        {deep && !isMine && (
                          <p className="text-[10px] font-semibold text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1 flex items-center gap-1">
                            <ShieldAlert className="w-3 h-3 text-amber-700 shrink-0" />
                            Deep water — remote translation or high-ground
                            handoff only.
                          </p>
                        )}
                        {joinError?.reportId === selectedMapReport.id && (
                          <p className="text-[11px] text-red-700 font-semibold">
                            {joinError.message}
                          </p>
                        )}

                        {isMine ? (
                          <button
                            type="button"
                            onClick={() => {
                              setActiveReportId(selectedMapReport.id);
                              setActiveTab("status");
                            }}
                            className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold shadow-xs transition"
                          >
                            <Droplets className="w-3.5 h-3.5" />
                            View My Status &amp; Share Card
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={
                              joiningReportId === selectedMapReport.id ||
                              !session
                            }
                            onClick={() =>
                              void handleConnectAndHelp(selectedMapReport)
                            }
                            className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-extrabold shadow-xs transition"
                          >
                            {joiningReportId === selectedMapReport.id ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                Connecting...
                              </>
                            ) : existingHelperThread ? (
                              <>
                                <MessageCircle className="w-3.5 h-3.5" />
                                Open Protected Chat
                              </>
                            ) : (
                              <>
                                <HeartHandshake className="w-3.5 h-3.5" />
                                Connect &amp; Help
                              </>
                            )}
                          </button>
                        )}
                      </>
                    );
                  })()}
                </div>
              ) : (
                !pickingOnMap &&
                verifiedReports.length > 0 && (
                  <div className="absolute bottom-3 inset-x-0 z-10 flex justify-center pointer-events-none px-3">
                    <div className="px-3 py-1.5 rounded-full bg-slate-900/85 text-white text-[11px] font-semibold shadow-md backdrop-blur">
                      Tap any street pin for depth, needs &amp; 1-tap help
                    </div>
                  </div>
                )
              )}
            </div>
          )}

          {/* TAB 4: HELP NEARBY (SOS FEED) */}
          {activeTab === "help" && (
            <div className="h-full flex flex-col overflow-hidden">
              {/* Sticky Filter Chips */}
              <div
                role="tablist"
                aria-label="Filter nearby street reports"
                className="shrink-0 bg-white/95 backdrop-blur border-b border-slate-200/90 px-3 py-2 flex items-center gap-1.5 overflow-x-auto"
              >
                {(
                  [
                    { id: "SOS", label: "Needs Help", count: feedCounts.sos },
                    { id: "ALL", label: "All Streets", count: feedCounts.all },
                    {
                      id: "MOTORBIKE_IMPASSABLE",
                      label: "Scooter Blocked",
                      count: feedCounts.scooterBlocked,
                    },
                  ] as const
                ).map((chip) => {
                  const active = feedFilter === chip.id;
                  return (
                    <button
                      key={chip.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setFeedFilter(chip.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap border transition shrink-0 ${
                        active
                          ? "bg-slate-900 text-white border-slate-900 shadow-2xs"
                          : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      <span>{chip.label}</span>
                      <span
                        className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${
                          active
                            ? "bg-white/20 text-white"
                            : chip.id === "SOS" && chip.count > 0
                            ? "bg-red-100 text-red-700"
                            : "bg-slate-200/80 text-slate-700"
                        }`}
                      >
                        {chip.count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Scrollable Nearby Feed */}
              <div className="flex-1 min-h-0 overflow-y-auto px-3 py-3 space-y-3">
                {loading && verifiedReports.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-2">
                    <Loader2 className="w-6 h-6 text-emerald-600 animate-spin mx-auto" />
                    <p className="text-xs font-semibold text-slate-700">
                      Loading live street updates...
                    </p>
                  </div>
                ) : filteredReports.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-slate-200 p-7 text-center space-y-2.5">
                    <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto">
                      <CheckCircle2 className="w-5 h-5" />
                    </div>
                    <h2 className="text-sm font-bold text-slate-900">
                      {feedFilter === "SOS"
                        ? "No open help requests right now"
                        : feedFilter === "MOTORBIKE_IMPASSABLE"
                        ? "No streets blocked for scooters"
                        : "All clear on nearby streets"}
                    </h2>
                    <p className="text-xs text-slate-600">
                      New street updates and neighbour help calls appear here in
                      real time.
                    </p>
                    {feedFilter !== "ALL" && (
                      <button
                        type="button"
                        onClick={() => setFeedFilter("ALL")}
                        className="inline-flex items-center gap-1.5 text-xs font-bold px-3.5 py-2 rounded-xl bg-slate-900 text-white hover:bg-slate-800"
                      >
                        Show All Streets
                      </button>
                    )}
                  </div>
                ) : (
                  filteredReports.map((report) => {
                    const isOwnReport =
                      Boolean(session) && report.reporterId === session?.userId;
                    const openSos = isOpenSos(report);
                    const deepCaution = isDeepOrHazardous(report);
                    const trend = getTrendBadge(report.corridorTrend);
                    const TrendIcon = trend.Icon;
                    const walk = getWalkBadge(
                      report.visionAssessment.passability.pedestrian
                    );
                    const scooter = getScooterBadge(
                      report.visionAssessment.passability.motorbike
                    );
                    const car = getCarBadge(
                      report.visionAssessment.passability.sedan
                    );
                    const aidCategories = getCombinedAidCategories(report);
                    const existingThread = myHelperThreadByReportId.get(
                      report.id
                    );
                    const threadUnread = existingThread
                      ? getUnreadCount(existingThread.id)
                      : 0;
                    const isJoining = joiningReportId === report.id;
                    const audioKey = `feed-${report.id}`;
                    const isPlaying = playingAudioKey === audioKey;
                    const cardError =
                      joinError?.reportId === report.id
                        ? joinError.message
                        : null;

                    const showLocalTranslation =
                      Boolean(report.voiceSos?.localTranslation) &&
                      report.voiceSos?.localTranslation.trim().toLowerCase() !==
                        report.voiceSos?.englishTranslation
                          .trim()
                          .toLowerCase();

                    return (
                      <article
                        key={report.id}
                        className={`bg-white rounded-2xl border overflow-hidden transition ${
                          isOwnReport
                            ? "border-sky-200 shadow-2xs"
                            : openSos
                            ? "border-red-200 shadow-xs"
                            : "border-slate-200 shadow-2xs"
                        }`}
                      >
                        {/* Ribbon: SOS or Your Report */}
                        {(openSos || isOwnReport) && (
                          <div
                            className={`px-3 py-1.5 border-b flex items-center justify-between gap-2 ${
                              isOwnReport
                                ? "bg-sky-50 border-sky-100"
                                : "bg-red-50 border-red-100"
                            }`}
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              {isOwnReport && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-600 text-white text-[10px] font-extrabold uppercase tracking-wide shrink-0">
                                  Your Report
                                </span>
                              )}
                              {openSos && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-extrabold uppercase tracking-wide shrink-0">
                                  <LifeBuoy className="w-3 h-3" />
                                  SOS
                                </span>
                              )}
                              {report.voiceSos?.urgency && (
                                <span
                                  className={`text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded-full shrink-0 ${
                                    report.voiceSos.urgency === "CRITICAL"
                                      ? "bg-red-900 text-white"
                                      : report.voiceSos.urgency === "HIGH"
                                      ? "bg-orange-600 text-white"
                                      : "bg-amber-200 text-amber-950"
                                  }`}
                                >
                                  {report.voiceSos.urgency}
                                </span>
                              )}
                              {!isOwnReport && (
                                <span className="text-[11px] font-semibold text-red-950 truncate">
                                  {report.reporterName}
                                </span>
                              )}
                            </div>
                            <span
                              className={`text-[10px] font-bold shrink-0 ${
                                isOwnReport ? "text-sky-800" : "text-red-700"
                              }`}
                            >
                              {report.aidRequest.status === "DISPATCHED"
                                ? "Dispatched"
                                : report.aidRequest.status === "MATCHED"
                                ? "Helper Active"
                                : openSos
                                ? "Needs Help"
                                : "Verified"}
                            </span>
                          </div>
                        )}

                        <div className="p-3 space-y-2.5">
                          {/* Thumbnail + Street Info */}
                          <div className="flex items-start gap-2.5">
                            <button
                              type="button"
                              onClick={() => {
                                if (report.imageDataUrl) {
                                  setPreviewPhoto({
                                    url: report.imageDataUrl,
                                    title: `${report.publicLocation.streetName} · ${report.visionAssessment.minDepthCm}–${report.visionAssessment.maxDepthCm} cm`,
                                  });
                                }
                              }}
                              className="relative w-20 h-20 rounded-xl overflow-hidden bg-slate-100 border border-slate-200 shrink-0 group"
                              title="Tap to enlarge street photo"
                            >
                              {report.imageDataUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={report.imageDataUrl}
                                  alt={`Flooded street near ${report.publicLocation.streetName}`}
                                  className="w-full h-full object-cover group-hover:scale-105 transition duration-200"
                                />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center text-slate-400">
                                  <Droplets className="w-5 h-5" />
                                </div>
                              )}
                              <span
                                className={`absolute bottom-1 left-1 right-1 text-center py-0.5 rounded-md text-[10px] font-extrabold leading-none shadow ${getDepthPillClasses(
                                  report
                                )}`}
                              >
                                {report.visionAssessment.minDepthCm}–
                                {report.visionAssessment.maxDepthCm}cm
                              </span>
                            </button>

                            <div className="flex-1 min-w-0 space-y-1.5">
                              <div className="flex items-start justify-between gap-1.5">
                                <h2 className="text-sm font-extrabold text-slate-900 leading-tight line-clamp-2">
                                  {report.publicLocation.streetName}
                                </h2>
                                <span
                                  className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${trend.className}`}
                                >
                                  <TrendIcon className="w-3 h-3" />
                                  {trend.label}
                                </span>
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-600">
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold">
                                  <Shield className="w-2.5 h-2.5" />
                                  ~75m zone
                                </span>
                                <span className="font-semibold text-slate-700">
                                  {report.visionAssessment.severityLabel}
                                </span>
                                <span>·</span>
                                <span>
                                  {formatRelativeTime(report.createdAt)}
                                </span>
                              </div>

                              {/* Compact Walk / Scooter / Car Pills */}
                              <div className="flex flex-wrap items-center gap-1">
                                <span
                                  className={`inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded-md border ${walk.className}`}
                                >
                                  <Footprints className="w-2.5 h-2.5 shrink-0" />
                                  {walk.short}
                                </span>
                                <span
                                  className={`inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded-md border ${scooter.className}`}
                                >
                                  <Bike className="w-2.5 h-2.5 shrink-0" />
                                  {scooter.short}
                                </span>
                                <span
                                  className={`inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded-md border ${car.className}`}
                                >
                                  <Car className="w-2.5 h-2.5 shrink-0" />
                                  {car.short}
                                </span>
                                {report.visionAssessment.passability
                                  .boatOnly && (
                                  <span className="inline-flex items-center text-[10px] font-extrabold px-1.5 py-0.5 rounded-md bg-red-600 text-white">
                                    Boat Only
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Voice SOS Summary + Audio */}
                          {report.voiceSos && (
                            <div className="rounded-xl bg-indigo-50/90 border border-indigo-200 p-2.5 space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded-full bg-indigo-600 text-white shrink-0">
                                    <Globe className="w-2.5 h-2.5" />
                                    Voice SOS
                                  </span>
                                  <span className="text-[11px] font-bold text-indigo-950 truncate">
                                    {report.voiceSos.detectedLanguage}
                                  </span>
                                </div>
                                {report.voiceSos.ttsAudioDataUrl && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      toggleAudioPlayback(
                                        audioKey,
                                        report.voiceSos!.ttsAudioDataUrl!
                                      )
                                    }
                                    className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full border transition shrink-0 ${
                                      isPlaying
                                        ? "bg-indigo-600 text-white border-indigo-600"
                                        : "bg-white text-indigo-800 border-indigo-200 hover:bg-indigo-100"
                                    }`}
                                  >
                                    {isPlaying ? (
                                      <>
                                        <Square className="w-2.5 h-2.5 fill-current" />
                                        Stop
                                      </>
                                    ) : (
                                      <>
                                        <Volume2 className="w-3 h-3" />
                                        Listen
                                      </>
                                    )}
                                  </button>
                                )}
                              </div>

                              <p className="text-xs font-semibold text-slate-900 leading-snug">
                                &ldquo;{report.voiceSos.englishTranslation}&rdquo;
                              </p>

                              {showLocalTranslation && (
                                <p className="text-[11px] font-medium text-indigo-950/90 leading-snug pt-1 border-t border-indigo-200/70">
                                  {report.voiceSos.localLanguageName || "Local"}
                                  : &ldquo;{report.voiceSos.localTranslation}
                                  &rdquo;
                                </p>
                              )}
                            </div>
                          )}

                          {/* Aid Categories & Notes */}
                          {(aidCategories.length > 0 ||
                            report.aidRequest.notes.trim().length > 0) && (
                            <div className="space-y-1.5">
                              {aidCategories.length > 0 && (
                                <div className="flex flex-wrap items-center gap-1">
                                  {aidCategories.map((cat) => (
                                    <span
                                      key={cat}
                                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${AID_CATEGORY_META[cat].className}`}
                                    >
                                      {AID_CATEGORY_META[cat].label}
                                    </span>
                                  ))}
                                </div>
                              )}
                              {report.aidRequest.notes.trim().length > 0 && (
                                <p className="text-[11px] text-slate-700 bg-slate-50 border border-slate-200/80 rounded-xl px-2.5 py-1.5 leading-snug">
                                  <span className="font-semibold text-slate-900">
                                    Note:
                                  </span>{" "}
                                  {report.aidRequest.notes}
                                </p>
                              )}
                            </div>
                          )}

                          {/* Deep-Water Caution Pill */}
                          {deepCaution && !isOwnReport && (
                            <div className="rounded-xl bg-amber-50 border border-amber-300/90 px-2.5 py-2 flex items-start gap-2 text-amber-950">
                              <ShieldAlert className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
                              <p className="text-[11px] font-medium leading-snug">
                                Deep water — coordinate remote translation,
                                upper-floor aid, or high-ground handoff only;
                                leave water rescue to Civil Defence
                                {report.regionalBrief?.emergencyNumber
                                  ? ` (${report.regionalBrief.emergencyNumber})`
                                  : ""}
                                .
                              </p>
                            </div>
                          )}

                          {cardError && (
                            <div className="rounded-xl bg-red-50 border border-red-200 px-2.5 py-1.5 text-[11px] text-red-800 font-medium">
                              {cardError}
                            </div>
                          )}

                          {/* Action Row */}
                          <div className="flex items-center gap-2 pt-0.5">
                            {isOwnReport ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveReportId(report.id);
                                  setActiveTab("status");
                                }}
                                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-900 border border-sky-200 text-xs font-extrabold transition"
                              >
                                <Droplets className="w-3.5 h-3.5" />
                                View Your Report Status
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={isJoining || !session}
                                onClick={() =>
                                  void handleConnectAndHelp(report)
                                }
                                className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-extrabold transition shadow-2xs disabled:opacity-50 ${
                                  existingThread
                                    ? "bg-slate-900 hover:bg-slate-800 text-white"
                                    : openSos
                                    ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                                    : "bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-300"
                                }`}
                              >
                                {isJoining ? (
                                  <>
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    Connecting...
                                  </>
                                ) : existingThread ? (
                                  <>
                                    <MessageCircle className="w-3.5 h-3.5" />
                                    Open Protected Chat
                                    {threadUnread > 0 && (
                                      <span className="px-1.5 py-0.5 rounded-full bg-emerald-500 text-white text-[10px] font-extrabold leading-none">
                                        {threadUnread}
                                      </span>
                                    )}
                                  </>
                                ) : (
                                  <>
                                    <HeartHandshake className="w-3.5 h-3.5" />
                                    {report.voiceSos ||
                                    aidCategories.includes("TRANSLATION")
                                      ? "Connect & Help · Translate"
                                      : "Connect & Help"}
                                  </>
                                )}
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => {
                                setSelectedMapReportId(report.id);
                                setPickingOnMap(false);
                                setActiveTab("map");
                              }}
                              className="p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 transition shrink-0"
                              title="View on street map"
                              aria-label={`View ${report.publicLocation.streetName} on map`}
                            >
                              <MapPin className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* TAB 5: UNIFIED CHATS INBOX */}
          {activeTab === "chats" && (
            <div className="h-full flex flex-col overflow-hidden bg-slate-50">
              {unifiedThreads.length === 0 ? (
                <div className="flex-1 overflow-y-auto p-5 flex flex-col items-center justify-center text-center space-y-4">
                  <div className="w-14 h-14 rounded-3xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center">
                    <MessageCircle className="w-7 h-7" />
                  </div>

                  {activeReport && isOpenSos(activeReport) ? (
                    <div className="space-y-2.5 max-w-xs">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 border border-amber-200 text-[11px] font-extrabold">
                        <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                        Your Help Request is Live
                      </span>
                      <h2 className="text-sm font-extrabold text-slate-900">
                        Waiting for a nearby neighbour to connect...
                      </h2>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        As soon as a neighbour taps Connect &amp; Help, your
                        auto-translated chat will open right here.
                      </p>
                      {activeReport.regionalBrief?.emergencyNumber && (
                        <a
                          href={`tel:${extractPrimaryDialNumber(
                            activeReport.regionalBrief.emergencyNumber
                          )}`}
                          className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold"
                        >
                          <PhoneCall className="w-3.5 h-3.5" />
                          Emergency Dial:{" "}
                          {activeReport.regionalBrief.emergencyNumber}
                        </a>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-1.5 max-w-xs">
                      <h2 className="text-base font-extrabold text-slate-900">
                        No active neighbour chats yet
                      </h2>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Request help on your flood report or tap{" "}
                        <strong>Connect &amp; Help</strong> on a nearby
                        neighbour&apos;s SOS to open a private, auto-translated
                        chat.
                      </p>
                    </div>
                  )}

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveTab("help")}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-xs"
                    >
                      <HeartHandshake className="w-4 h-4" />
                      Help Nearby
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab("report")}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-800 border border-slate-200 text-xs font-bold"
                    >
                      <Camera className="w-4 h-4" />
                      Report Flood
                    </button>
                  </div>

                  <div className="rounded-xl bg-emerald-950/95 text-emerald-50 px-3.5 py-2.5 max-w-xs text-left flex items-start gap-2">
                    <Shield className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
                    <p className="text-[11px] text-emerald-100/90 leading-snug">
                      Keep help dry and safe: meet on high ground, never enter
                      moving floodwater, and never ask for fees.
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  {/* Unified Horizontal Thread Switcher ("Getting Help" & "Helping Neighbour") */}
                  <div className="shrink-0 bg-white border-b border-slate-200 px-3 py-2 flex items-center gap-1.5 overflow-x-auto">
                    {unifiedThreads.map((thread) => {
                      const isCurrent = activeThread?.id === thread.id;
                      const isRequester =
                        session && thread.residentId === session.userId;
                      const counterpartName = isRequester
                        ? thread.helperName
                        : thread.residentName;
                      const counterpartLang = isRequester
                        ? thread.helperLang
                        : thread.residentLang;
                      const unread = getUnreadCount(thread.id);
                      const msgCount =
                        (messagesByThread.get(thread.id) ?? []).length;

                      return (
                        <button
                          key={thread.id}
                          type="button"
                          onClick={() => {
                            setActiveThreadId(thread.id);
                            setSelectedMapReportId(thread.reportId);
                          }}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap border transition shrink-0 ${
                            isCurrent
                              ? isRequester
                                ? "bg-sky-600 text-white border-sky-600 shadow-2xs"
                                : "bg-emerald-600 text-white border-emerald-600 shadow-2xs"
                              : "bg-slate-100 text-slate-800 border-slate-200 hover:bg-slate-200/80"
                          }`}
                        >
                          <span
                            className={`text-[9px] font-extrabold uppercase px-1.5 py-0.2 rounded-full ${
                              isCurrent
                                ? "bg-white/20 text-white"
                                : isRequester
                                ? "bg-sky-100 text-sky-800"
                                : "bg-emerald-100 text-emerald-800"
                            }`}
                          >
                            {isRequester ? "Getting Help" : "Helping"}
                          </span>
                          <span className="max-w-[100px] truncate">
                            {counterpartName}
                          </span>
                          <span
                            className={`text-[10px] font-bold px-1 py-0.2 rounded ${
                              isCurrent
                                ? "bg-white/20 text-white"
                                : "bg-white text-slate-600"
                            }`}
                          >
                            {getShortLangCode(counterpartLang)}
                          </span>
                          {unread > 0 ? (
                            <span className="px-1.5 py-0.2 rounded-full bg-red-600 text-white text-[10px] font-extrabold">
                              {unread}
                            </span>
                          ) : msgCount > 0 ? (
                            <span
                              className={`text-[10px] font-semibold ${
                                isCurrent ? "text-white/80" : "text-slate-500"
                              }`}
                            >
                              {msgCount}
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>

                  {/* Full-Focus ProtectedAidChat */}
                  <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-2.5">
                    {activeThread && session && (
                      <ProtectedAidChat
                        thread={activeThread}
                        messages={messages}
                        session={session}
                      />
                    )}
                    <div className="rounded-xl bg-emerald-950 text-emerald-50 px-3 py-2 flex items-center gap-2">
                      <Shield className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                      <p className="text-[11px] text-emerald-100/90 leading-snug">
                        Meet on high ground or upper floors only. Never enter
                        moving floodwater.
                      </p>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </main>

        {/* 3. Sticky 5-Tab Bottom Shortcut Bar */}
        <nav
          aria-label="Floodly Community navigation"
          className="h-16 shrink-0 bg-white border-t border-slate-200 grid grid-cols-5 z-30"
        >
          {/* 1. Report */}
          <button
            type="button"
            onClick={() => {
              setPickingOnMap(false);
              setActiveTab("report");
            }}
            aria-current={activeTab === "report" ? "page" : undefined}
            className={`relative flex flex-col items-center justify-center gap-1 transition ${
              activeTab === "report"
                ? "text-sky-700"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            {activeTab === "report" && (
              <span className="absolute top-0 inset-x-2 h-0.5 rounded-full bg-sky-600" />
            )}
            <span
              className={`relative px-2.5 py-1 rounded-full transition ${
                activeTab === "report" ? "bg-sky-50" : ""
              }`}
            >
              <Camera className="w-5 h-5" />
            </span>
            <span className="text-[10px] font-bold leading-none whitespace-nowrap tracking-tight">
              Report
            </span>
          </button>

          {/* 2. My Status */}
          <button
            type="button"
            onClick={() => {
              setPickingOnMap(false);
              setActiveTab("status");
            }}
            aria-current={activeTab === "status" ? "page" : undefined}
            className={`relative flex flex-col items-center justify-center gap-1 transition ${
              activeTab === "status"
                ? "text-sky-700"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            {activeTab === "status" && (
              <span className="absolute top-0 inset-x-2 h-0.5 rounded-full bg-sky-600" />
            )}
            <span
              className={`relative px-2.5 py-1 rounded-full transition ${
                activeTab === "status" ? "bg-sky-50" : ""
              }`}
            >
              <Droplets className="w-5 h-5" />
              {activeReport && (
                <span className="absolute top-0.5 right-1 w-2 h-2 rounded-full bg-sky-600 ring-2 ring-white" />
              )}
            </span>
            <span className="text-[10px] font-bold leading-none whitespace-nowrap tracking-tight">
              My Status
            </span>
          </button>

          {/* 3. Map */}
          <button
            type="button"
            onClick={() => setActiveTab("map")}
            aria-current={activeTab === "map" ? "page" : undefined}
            className={`relative flex flex-col items-center justify-center gap-1 transition ${
              activeTab === "map"
                ? "text-sky-700"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            {activeTab === "map" && (
              <span className="absolute top-0 inset-x-2 h-0.5 rounded-full bg-sky-600" />
            )}
            <span
              className={`relative px-2.5 py-1 rounded-full transition ${
                activeTab === "map" ? "bg-sky-50" : ""
              }`}
            >
              <MapPin className="w-5 h-5" />
              {feedCounts.all > 0 && (
                <span className="absolute -top-1 -right-0.5 min-w-[16px] h-[16px] px-1 rounded-full bg-slate-800 text-white text-[9px] font-extrabold flex items-center justify-center leading-none">
                  {feedCounts.all}
                </span>
              )}
            </span>
            <span className="text-[10px] font-bold leading-none whitespace-nowrap tracking-tight">
              Map
            </span>
          </button>

          {/* 4. Help Nearby */}
          <button
            type="button"
            onClick={() => {
              setPickingOnMap(false);
              setActiveTab("help");
            }}
            aria-current={activeTab === "help" ? "page" : undefined}
            className={`relative flex flex-col items-center justify-center gap-1 transition ${
              activeTab === "help"
                ? "text-emerald-700"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            {activeTab === "help" && (
              <span className="absolute top-0 inset-x-2 h-0.5 rounded-full bg-emerald-600" />
            )}
            <span
              className={`relative px-2.5 py-1 rounded-full transition ${
                activeTab === "help" ? "bg-emerald-50" : ""
              }`}
            >
              <HeartHandshake className="w-5 h-5" />
              {feedCounts.sosBadge > 0 && (
                <span className="absolute -top-1 -right-0.5 min-w-[16px] h-[16px] px-1 rounded-full bg-red-600 text-white text-[9px] font-extrabold flex items-center justify-center leading-none shadow-xs">
                  {feedCounts.sosBadge}
                </span>
              )}
            </span>
            <span className="text-[10px] font-bold leading-none whitespace-nowrap tracking-tight">
              Help Nearby
            </span>
          </button>

          {/* 5. Chats */}
          <button
            type="button"
            onClick={() => {
              setPickingOnMap(false);
              setActiveTab("chats");
            }}
            aria-current={activeTab === "chats" ? "page" : undefined}
            className={`relative flex flex-col items-center justify-center gap-1 transition ${
              activeTab === "chats"
                ? "text-emerald-700"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            {activeTab === "chats" && (
              <span className="absolute top-0 inset-x-2 h-0.5 rounded-full bg-emerald-600" />
            )}
            <span
              className={`relative px-2.5 py-1 rounded-full transition ${
                activeTab === "chats" ? "bg-emerald-50" : ""
              }`}
            >
              <MessageCircle className="w-5 h-5" />
              {chatBadgeCount > 0 && (
                <span
                  className={`absolute -top-1 -right-0.5 min-w-[16px] h-[16px] px-1 rounded-full text-white text-[9px] font-extrabold flex items-center justify-center leading-none shadow-xs ${
                    totalUnreadCount > 0 ? "bg-red-600" : "bg-emerald-600"
                  }`}
                >
                  {chatBadgeCount}
                </span>
              )}
            </span>
            <span className="text-[10px] font-bold leading-none whitespace-nowrap tracking-tight">
              Chats
            </span>
          </button>
        </nav>

        {/* Shareable Social Flood Card Modal */}
        {showShareModal && activeReport && (
          <SocialFloodCardModal
            report={activeReport}
            onClose={() => setShowShareModal(false)}
          />
        )}

        {/* Official Regional Hotline Brief Modal */}
        {showHotlineSheet && activeReport && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Official Regional Hotline Brief"
            onClick={() => setShowHotlineSheet(false)}
            className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-3"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden"
            >
              <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-extrabold text-slate-900">
                    Official Emergency Hotline Brief
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    {activeReport.regionalBrief.agencyName} ·{" "}
                    {activeReport.regionalBrief.civicChannelLabel}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowHotlineSheet(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100"
                  aria-label="Close hotline sheet"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 space-y-3">
                <a
                  href={`tel:${extractPrimaryDialNumber(
                    activeReport.regionalBrief.emergencyNumber
                  )}`}
                  className="w-full py-2.5 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-xs"
                >
                  <PhoneCall className="w-4 h-4" />
                  Call {activeReport.regionalBrief.agencyName} (
                  {activeReport.regionalBrief.emergencyNumber})
                </a>

                <pre className="text-[11px] font-sans whitespace-pre-wrap bg-slate-50 border border-slate-200 rounded-xl p-3 text-slate-800 max-h-48 overflow-y-auto leading-relaxed">
                  {activeReport.regionalBrief.formattedBriefText}
                </pre>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyHotlineBrief()}
                    className="py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                  >
                    {copiedBrief ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        Copied Brief
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copy Brief
                      </>
                    )}
                  </button>
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(
                      activeReport.regionalBrief.formattedBriefText
                    )}`}
                    target="_blank"
                    rel="noreferrer"
                    className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    WhatsApp Brief
                  </a>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Street Photo Lightbox Modal */}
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
              className="bg-white rounded-2xl overflow-hidden max-w-md w-full shadow-2xl border border-slate-200"
            >
              <div className="px-3.5 py-2.5 flex items-center justify-between border-b border-slate-100">
                <p className="text-xs font-bold text-slate-900 truncate">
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
              <div className="bg-slate-950 max-h-[70vh] flex items-center justify-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={previewPhoto.url}
                  alt={previewPhoto.title}
                  className="max-h-[70vh] w-auto object-contain"
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
