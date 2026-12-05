"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Camera,
  Mic,
  Square,
  MapPin,
  LocateFixed,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  Droplets,
  Share2,
  PhoneCall,
  Copy,
  Check,
  Volume2,
  VolumeX,
  Footprints,
  Bike,
  Car,
  Ship,
  HeartHandshake,
  MessageCircle,
  Loader2,
  Plus,
  User,
  Globe,
  ChevronDown,
  ChevronUp,
  Trash2,
  CheckCircle2,
  Navigation,
  ExternalLink,
  Ruler,
  Waves,
  X,
  FileText,
} from "lucide-react";
import type {
  AidCategory,
  FloodReport,
  LowConfidenceDepthTap,
  TabUserSession,
  UploadSafetyDecision,
} from "@/lib/types";
import {
  getOrCreateTabSession,
  SUPPORTED_LANGUAGES,
  updateTabSession,
} from "@/lib/session";
import {
  syncMutationToFirestoreAndTabs,
  useFloodlyRealtime,
} from "@/lib/realtime-client";
import { FloodGoogleMap } from "@/components/FloodGoogleMap";
import { ProtectedAidChat } from "@/components/ProtectedAidChat";
import { SocialFloodCardModal } from "./SocialFloodCardModal";

type ResidentTab = "report" | "assessment" | "map" | "help";

const DEFAULT_COORDS = { lat: 1.3048, lng: 103.8318 };
const DEFAULT_STREET = "Current Street Sector";

const AID_CATEGORY_OPTIONS: Array<{
  id: AidCategory;
  label: string;
  shortDesc: string;
}> = [
  { id: "MEDICAL", label: "Medical", shortDesc: "Meds or injury" },
  { id: "FOOD_WATER", label: "Food & Water", shortDesc: "Drinking water" },
  { id: "EVACUATION", label: "Evacuation", shortDesc: "Safe transport" },
  { id: "TRANSLATION", label: "Translation", shortDesc: "Language help" },
];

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

function extractPrimaryDialNumber(raw: string): string {
  const firstSegment = raw.split("/")[0] || raw;
  const cleaned = firstSegment.replace(/[^0-9+*#]/g, "");
  return cleaned || "995";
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

function formatSeconds(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function getTrendBadge(trend: FloodReport["corridorTrend"]): {
  label: string;
  className: string;
} {
  if (trend === "RISING") {
    return {
      label: "↑ Rising",
      className: "bg-red-100 text-red-700 border-red-200",
    };
  }
  if (trend === "RECEDING") {
    return {
      label: "↓ Receding",
      className: "bg-emerald-100 text-emerald-700 border-emerald-200",
    };
  }
  return {
    label: "→ Stable",
    className: "bg-sky-100 text-sky-700 border-sky-200",
  };
}

function getPedestrianStyle(
  val: FloodReport["visionAssessment"]["passability"]["pedestrian"]
): { label: string; classes: string } {
  if (val === "SAFE") {
    return {
      label: "Safe to Walk",
      classes: "bg-emerald-50 text-emerald-800 border-emerald-200",
    };
  }
  if (val === "CAUTION") {
    return {
      label: "Walk w/ Caution",
      classes: "bg-amber-50 text-amber-800 border-amber-200",
    };
  }
  return {
    label: "Unsafe to Walk",
    classes: "bg-red-50 text-red-800 border-red-200",
  };
}

function getMotorbikeStyle(
  val: FloodReport["visionAssessment"]["passability"]["motorbike"]
): { label: string; classes: string } {
  if (val === "PASSABLE") {
    return {
      label: "Passable",
      classes: "bg-emerald-50 text-emerald-800 border-emerald-200",
    };
  }
  if (val === "STALL_RISK") {
    return {
      label: "Stall Risk",
      classes: "bg-amber-50 text-amber-800 border-amber-200",
    };
  }
  return {
    label: "Impassable",
    classes: "bg-red-50 text-red-800 border-red-200",
  };
}

function getSedanStyle(
  val: FloodReport["visionAssessment"]["passability"]["sedan"]
): { label: string; classes: string } {
  if (val === "PASSABLE") {
    return {
      label: "Passable",
      classes: "bg-emerald-50 text-emerald-800 border-emerald-200",
    };
  }
  if (val === "HIGH_RISK") {
    return {
      label: "High Risk",
      classes: "bg-amber-50 text-amber-800 border-amber-200",
    };
  }
  return {
    label: "Impassable",
    classes: "bg-red-50 text-red-800 border-red-200",
  };
}

function getAidStatusBadge(report: FloodReport): {
  label: string;
  classes: string;
} {
  const { status, matchedHelperName } = report.aidRequest;
  if (status === "RESOLVED") {
    return {
      label: "Help Resolved",
      classes: "bg-emerald-100 text-emerald-800 border-emerald-200",
    };
  }
  if (status === "DISPATCHED") {
    return {
      label: "Emergency Dispatch Active",
      classes: "bg-purple-100 text-purple-800 border-purple-200",
    };
  }
  if (status === "MATCHED") {
    return {
      label: matchedHelperName
        ? `Connected with ${matchedHelperName}`
        : "Neighbour Helper Connected",
      classes: "bg-emerald-100 text-emerald-800 border-emerald-200",
    };
  }
  if (status === "OPEN") {
    return {
      label: "Live to Nearby Neighbours",
      classes: "bg-amber-100 text-amber-900 border-amber-200",
    };
  }
  return {
    label: "No Help Requested",
    classes: "bg-slate-100 text-slate-600 border-slate-200",
  };
}

export function ResidentPortal() {
  const { reports, threads, messages } = useFloodlyRealtime();

  // Active bottom navigation tab
  const [activeTab, setActiveTab] = useState<ResidentTab>("report");

  // Per-tab isolated session
  const [session, setSession] = useState<TabUserSession | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [langDraft, setLangDraft] = useState("English");

  // Intake form state
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [resizingImage, setResizingImage] = useState(false);
  const [coords, setCoords] = useState<{ lat: number; lng: number }>(DEFAULT_COORDS);
  const [gpsStatus, setGpsStatus] = useState<
    "idle" | "locating" | "locked" | "pinned" | "fallback"
  >("idle");
  const [streetName, setStreetName] = useState(DEFAULT_STREET);
  const [city, setCity] = useState("");
  const [showLocationExtras, setShowLocationExtras] = useState(false);
  const [notes, setNotes] = useState("");
  const [preAidNeeded, setPreAidNeeded] = useState(false);
  const [preAidCategories, setPreAidCategories] = useState<AidCategory[]>([]);

  // Voice SOS recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [audioDataUrl, setAudioDataUrl] = useState<string | null>(null);
  const [micError, setMicError] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Submission & active report state
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [blockedDecision, setBlockedDecision] =
    useState<UploadSafetyDecision | null>(null);
  const [activeReportId, setActiveReportId] = useState<string | null>(null);
  const [localReportFallback, setLocalReportFallback] =
    useState<FloodReport | null>(null);

  // Post-upload interactive states
  const [tappingAnchor, setTappingAnchor] =
    useState<LowConfidenceDepthTap | null>(null);
  const [updatingAid, setUpdatingAid] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showHotlineSheet, setShowHotlineSheet] = useState(false);
  const [copiedBrief, setCopiedBrief] = useState(false);
  const [isPlayingGuidance, setIsPlayingGuidance] = useState(false);
  const [dangerExpanded, setDangerExpanded] = useState(false);
  const guidanceAudioRef = useRef<HTMLAudioElement | null>(null);

  // Map & thread UI state
  const [pickingOnMap, setPickingOnMap] = useState(false);
  const [selectedMapReportId, setSelectedMapReportId] = useState<string | null>(
    null
  );
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null);
  const [seenChatCount, setSeenChatCount] = useState(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Hydrate tab session + gentle GPS auto-detect on mount
  useEffect(() => {
    const s = getOrCreateTabSession("RESIDENT");
    setSession(s);
    setNameDraft(s.displayName);
    setLangDraft(s.preferredLanguage);

    if (typeof navigator !== "undefined" && "geolocation" in navigator) {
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
        { enableHighAccuracy: false, timeout: 6000, maximumAge: 60000 }
      );
    } else {
      setGpsStatus("fallback");
    }
  }, []);

  // Cleanup recording & audio playback on unmount
  useEffect(() => {
    return () => {
      if (recordTimerRef.current) clearInterval(recordTimerRef.current);
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (guidanceAudioRef.current) {
        guidanceAudioRef.current.pause();
      }
    };
  }, []);

  // Reports authored by this resident tab
  const myReports = useMemo(() => {
    if (!session) return [];
    return reports.filter((r) => r.reporterId === session.userId);
  }, [reports, session]);

  // Live synced active report
  const activeReport = useMemo<FloodReport | null>(() => {
    if (activeReportId) {
      const liveMatch = reports.find((r) => r.id === activeReportId);
      if (liveMatch) return liveMatch;
      if (localReportFallback && localReportFallback.id === activeReportId) {
        return localReportFallback;
      }
    }
    if (myReports.length > 0) {
      return myReports[0];
    }
    return null;
  }, [activeReportId, reports, localReportFallback, myReports]);

  // Active neighbour threads for this resident or active report
  const myThreads = useMemo(() => {
    return threads.filter(
      (t) =>
        (activeReport && t.reportId === activeReport.id) ||
        (session && t.residentId === session.userId)
    );
  }, [threads, activeReport, session]);

  const activeThread = useMemo(() => {
    if (myThreads.length === 0) return null;
    if (selectedThreadId) {
      const found = myThreads.find((t) => t.id === selectedThreadId);
      if (found) return found;
    }
    return myThreads[0];
  }, [myThreads, selectedThreadId]);

  // Count messages belonging to this resident's threads for badge indicator
  const myThreadMessageCount = useMemo(() => {
    if (myThreads.length === 0) return 0;
    const ids = new Set(myThreads.map((t) => t.id));
    return messages.filter((m) => ids.has(m.threadId)).length;
  }, [myThreads, messages]);

  useEffect(() => {
    if (activeTab === "help") {
      setSeenChatCount(myThreadMessageCount);
    }
  }, [activeTab, myThreadMessageCount]);

  const unreadChatCount =
    activeTab === "help"
      ? 0
      : Math.max(0, myThreadMessageCount - seenChatCount);

  const selectedMapReport = useMemo(
    () => reports.find((r) => r.id === selectedMapReportId) ?? null,
    [reports, selectedMapReportId]
  );

  function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    const cleanedName = nameDraft.trim() || "Resident";
    const updated = updateTabSession("RESIDENT", {
      displayName: cleanedName,
      preferredLanguage: langDraft,
    });
    setSession(updated);
    setNameDraft(updated.displayName);
    setLangDraft(updated.preferredLanguage);
    setProfileOpen(false);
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
        setPickingOnMap(false);
      },
      () => {
        setGpsStatus("fallback");
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }

  function handlePickLocation(nextCoords: { lat: number; lng: number }) {
    setCoords({
      lat: Number(nextCoords.lat.toFixed(5)),
      lng: Number(nextCoords.lng.toFixed(5)),
    });
    setGpsStatus("pinned");
    setSelectedMapReportId(null);
  }

  function openMapPinPicker() {
    setPickingOnMap(true);
    setSelectedMapReportId(null);
    setActiveTab("map");
  }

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
      setSubmitError("Could not process that photo. Please try another image.");
    } finally {
      setResizingImage(false);
    }
  }

  async function startVoiceSosRecording() {
    setMicError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
        if (recordTimerRef.current) {
          clearInterval(recordTimerRef.current);
          recordTimerRef.current = null;
        }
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
      recordTimerRef.current = setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setMicError(
        "Microphone access unavailable. You can still type a note in any language."
      );
    }
  }

  function stopVoiceSosRecording() {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  }

  function togglePreAidCategory(cat: AidCategory) {
    setPreAidCategories((prev) => {
      const exists = prev.includes(cat);
      const next = exists ? prev.filter((c) => c !== cat) : [...prev, cat];
      if (next.length > 0) {
        setPreAidNeeded(true);
      }
      return next;
    });
  }

  function playGuidanceAudio(url: string) {
    try {
      if (guidanceAudioRef.current) {
        guidanceAudioRef.current.pause();
        guidanceAudioRef.current = null;
      }
      const audio = new Audio(url);
      guidanceAudioRef.current = audio;
      audio.onended = () => setIsPlayingGuidance(false);
      audio.onerror = () => setIsPlayingGuidance(false);
      setIsPlayingGuidance(true);
      void audio.play().catch(() => {
        setIsPlayingGuidance(false);
      });
    } catch {
      setIsPlayingGuidance(false);
    }
  }

  function stopGuidanceAudio() {
    if (guidanceAudioRef.current) {
      guidanceAudioRef.current.pause();
      guidanceAudioRef.current = null;
    }
    setIsPlayingGuidance(false);
  }

  async function handleSubmitReport(e: React.FormEvent) {
    e.preventDefault();
    if (!imageDataUrl) {
      setSubmitError("Please take or choose a street flood photo first.");
      return;
    }
    if (isRecording) {
      stopVoiceSosRecording();
      return;
    }

    const activeSession = session ?? getOrCreateTabSession("RESIDENT");
    setSubmitting(true);
    setSubmitError(null);
    setBlockedDecision(null);

    try {
      const res = await fetch("/api/intake", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reporterId: activeSession.userId,
          reporterName: activeSession.displayName,
          preferredLanguage: activeSession.preferredLanguage,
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

      const data = await res.json();
      if (!res.ok) {
        setSubmitError(data.error || "Could not assess this photo right now.");
        return;
      }

      if (data.blocked) {
        setBlockedDecision(data.safetyDecision as UploadSafetyDecision);
        await syncMutationToFirestoreAndTabs({ trace: data.trace });
        return;
      }

      const published = data.report as FloodReport;
      await syncMutationToFirestoreAndTabs({
        report: published,
        trace: data.trace,
      });

      setLocalReportFallback(published);
      setActiveReportId(published.id);
      setSelectedMapReportId(published.id);

      // Clear media inputs for clean next report while keeping street/location handy
      setImageDataUrl(null);
      setAudioDataUrl(null);
      setNotes("");
      setPreAidNeeded(false);
      setPreAidCategories([]);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }

      // Immediately switch to Assessment tab so resident sees their result without scrolling
      setActiveTab("assessment");

      // Gently auto-play spoken native guidance if available (user can replay with 1 tap)
      if (published.voiceSos?.ttsAudioDataUrl) {
        playGuidanceAudio(published.voiceSos.ttsAudioDataUrl);
      }
    } catch {
      setSubmitError("Network issue sending report. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAnchorTap(anchorTap: LowConfidenceDepthTap) {
    if (!activeReport) return;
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
      const data = await res.json();
      if (res.ok && data.report) {
        setLocalReportFallback(data.report as FloodReport);
        await syncMutationToFirestoreAndTabs({
          report: data.report,
          trace: data.trace,
        });
      }
    } catch {
      // ignore transient error
    } finally {
      setTappingAnchor(null);
    }
  }

  async function handleUpdatePostAid(
    nextNeeded: boolean,
    nextCategories: AidCategory[]
  ) {
    if (!activeReport) return;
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
      const data = await res.json();
      if (res.ok && data.report) {
        setLocalReportFallback(data.report as FloodReport);
        await syncMutationToFirestoreAndTabs({
          report: data.report,
          trace: data.trace,
        });
      }
    } catch {
      // ignore transient error
    } finally {
      setUpdatingAid(false);
    }
  }

  function handleTogglePostAidCategory(cat: AidCategory) {
    if (!activeReport) return;
    const current = activeReport.aidRequest.categories;
    const exists = current.includes(cat);
    const nextCats = exists
      ? current.filter((c) => c !== cat)
      : [...current, cat];
    const nextNeeded = nextCats.length > 0 ? true : activeReport.aidRequest.needed;
    void handleUpdatePostAid(nextNeeded, nextCats);
  }

  async function handleCopyCivicBrief(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedBrief(true);
      setTimeout(() => setCopiedBrief(false), 2400);
    } catch {
      // ignore
    }
  }

  function startNewReport() {
    stopGuidanceAudio();
    setBlockedDecision(null);
    setSubmitError(null);
    setActiveTab("report");
  }

  const dangerWarningText = activeReport
    ? activeReport.safetyDecision.reporterDangerWarning ||
      (activeReport.safetyDecision.verdict === "ALLOW_WITH_WARNING"
        ? activeReport.safetyDecision.reason
        : null)
    : null;

  return (
    <div className="h-dvh w-full bg-slate-100 overflow-hidden">
      <div className="max-w-md mx-auto h-dvh flex flex-col bg-slate-50 shadow-sm overflow-hidden relative text-slate-900">
        {/* ============================================================ */}
        {/* 1. COMPACT STICKY TOP APP BAR (~52px)                         */}
        {/* ============================================================ */}
        <header className="h-[52px] shrink-0 bg-white border-b border-slate-200/90 px-3.5 flex items-center justify-between gap-2 z-30">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-500 to-blue-700 text-white flex items-center justify-center shadow-xs shrink-0">
              <Droplets className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm font-extrabold tracking-tight text-slate-900 leading-none">
                Floodly
              </h1>
              <p className="text-[10px] text-slate-500 font-medium mt-0.5 truncate">
                Street Safety &amp; Aid
              </p>
            </div>
          </div>

          {/* Tap-to-Edit User & Language Pill */}
          <button
            type="button"
            onClick={() => setProfileOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-slate-100 hover:bg-slate-200/80 border border-slate-200 text-[11px] font-semibold text-slate-800 transition max-w-[60%] cursor-pointer"
            title="Edit your name and preferred language"
          >
            <User className="w-3.5 h-3.5 text-blue-600 shrink-0" />
            <span className="truncate">
              {session ? session.displayName : "Resident"}
            </span>
            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-white text-slate-600 border border-slate-200 shrink-0">
              {session ? session.preferredLanguage.split(" ")[0] : "English"}
            </span>
            {profileOpen ? (
              <ChevronUp className="w-3 h-3 text-slate-500 shrink-0" />
            ) : (
              <ChevronDown className="w-3 h-3 text-slate-500 shrink-0" />
            )}
          </button>
        </header>

        {/* Compact Profile & Language Popover Drawer */}
        {profileOpen && (
          <>
            <div
              className="fixed inset-0 z-20 bg-slate-950/20"
              onClick={() => setProfileOpen(false)}
            />
            <form
              onSubmit={handleSaveProfile}
              className="absolute top-[52px] inset-x-0 z-30 px-3.5 py-3 bg-white border-b border-slate-200 shadow-lg space-y-2.5"
            >
              <div className="grid grid-cols-1 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Display Name (shown to nearby helpers)
                  </label>
                  <input
                    type="text"
                    value={nameDraft}
                    onChange={(e) => setNameDraft(e.target.value)}
                    placeholder="e.g. Kenji (Tourist)"
                    className="w-full text-xs px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Preferred Language
                  </label>
                  <div className="relative">
                    <Globe className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      value={langDraft}
                      onChange={(e) => setLangDraft(e.target.value)}
                      className="w-full text-xs pl-8 pr-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 bg-slate-50"
                    >
                      {SUPPORTED_LANGUAGES.map((lang) => (
                        <option key={lang} value={lang}>
                          {lang}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
              <div className="flex items-center justify-between pt-0.5">
                <span className="text-[10px] text-slate-500">
                  No login required · Private to this tab
                </span>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition cursor-pointer"
                >
                  Save
                </button>
              </div>
            </form>
          </>
        )}

        {/* ============================================================ */}
        {/* STICKY RED LIFE-SAFETY STRIP (WHEN DANGER WARNING PRESENT)    */}
        {/* ============================================================ */}
        {dangerWarningText && (
          <div
            role="alert"
            onClick={() => setDangerExpanded((v) => !v)}
            className="shrink-0 bg-red-600 text-white px-3.5 py-2 border-b border-red-700 z-20 cursor-pointer select-none"
          >
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-red-100 shrink-0 mt-0.5" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-black uppercase tracking-wide text-white">
                    Move to Higher Ground
                  </span>
                  <span className="text-[10px] font-bold text-red-100 shrink-0">
                    {dangerExpanded ? "Hide" : "Details"}
                  </span>
                </div>
                <p
                  className={`text-[11px] text-red-50 leading-snug mt-0.5 ${
                    dangerExpanded ? "" : "line-clamp-2"
                  }`}
                >
                  {dangerWarningText}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* ============================================================ */}
        {/* 2. FOCUSED ACTIVE TAB VIEWPORT (ONLY ONE SCREEN AT A TIME)    */}
        {/* ============================================================ */}

        {/* ---------- TAB 1: REPORT ---------- */}
        {activeTab === "report" && (
          <main className="flex-1 min-h-0 overflow-y-auto px-3.5 py-3 space-y-3">
            {/* Calm Blocked Upload Notice */}
            {blockedDecision && (
              <section className="rounded-2xl bg-white border-2 border-amber-300 shadow-xs p-3.5 space-y-2.5">
                <div className="flex items-start gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                    <ShieldAlert className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <h2 className="text-xs font-extrabold text-slate-900">
                      Photo Not Published to Street Map
                    </h2>
                    <p className="text-[11px] text-slate-600 leading-relaxed">
                      {blockedDecision.reason}
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <span className="text-[10px] text-slate-500">
                    Safety Shield keeps flood alerts accurate.
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setBlockedDecision(null);
                      setImageDataUrl(null);
                      if (fileInputRef.current) fileInputRef.current.value = "";
                    }}
                    className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold shrink-0 cursor-pointer"
                  >
                    Try Another Photo
                  </button>
                </div>
              </section>
            )}

            <form
              onSubmit={handleSubmitReport}
              className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-3.5 space-y-3"
            >
              {/* Photo Dropzone */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-extrabold text-slate-900">
                    Street Flood Photo
                  </label>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[10px] font-bold text-emerald-700">
                    <ShieldCheck className="w-3 h-3" />
                    ~75m Privacy
                  </span>
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="hidden"
                  id="floodly-photo-input"
                />

                {!imageDataUrl ? (
                  <label
                    htmlFor="floodly-photo-input"
                    className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-sky-300 bg-sky-50/50 hover:bg-sky-50 px-4 py-5 text-center transition cursor-pointer"
                  >
                    <div className="w-11 h-11 rounded-2xl bg-sky-600 text-white flex items-center justify-center shadow-xs">
                      {resizingImage ? (
                        <Loader2 className="w-5 h-5 animate-spin" />
                      ) : (
                        <Camera className="w-5 h-5" />
                      )}
                    </div>
                    <div>
                      <p className="text-xs font-extrabold text-slate-900">
                        {resizingImage
                          ? "Preparing fast upload..."
                          : "Tap to Snap or Upload Photo"}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Include a kerb, tyre, or step from dry ground
                      </p>
                    </div>
                  </label>
                ) : (
                  <div className="relative rounded-2xl overflow-hidden border border-slate-200 bg-slate-900">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={imageDataUrl}
                      alt="Selected flood photo preview"
                      className="w-full h-40 object-cover"
                    />
                    <div className="absolute top-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-950/75 text-white text-[10px] font-semibold backdrop-blur-xs">
                      <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                      Photo Ready
                    </div>
                    <div className="absolute bottom-2 right-2 flex items-center gap-1.5">
                      <label
                        htmlFor="floodly-photo-input"
                        className="px-2.5 py-1 rounded-xl bg-white/95 hover:bg-white text-slate-900 text-[11px] font-bold shadow-xs cursor-pointer"
                      >
                        Change
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setImageDataUrl(null);
                          if (fileInputRef.current) fileInputRef.current.value = "";
                        }}
                        className="p-1.5 rounded-xl bg-slate-950/80 hover:bg-red-600 text-white shadow-xs transition cursor-pointer"
                        aria-label="Remove photo"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* 1-Tap Voice SOS Mic Pill + Compact Optional Note */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 leading-tight">
                      Voice SOS{" "}
                      <span className="font-normal text-slate-500">(Any language)</span>
                    </p>
                    <p className="text-[10px] text-slate-500 truncate mt-0.5">
                      Speak naturally — we reply in your language
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={
                      isRecording ? stopVoiceSosRecording : startVoiceSosRecording
                    }
                    className={`px-3 py-2 rounded-full text-xs font-bold inline-flex items-center gap-1.5 shrink-0 transition cursor-pointer shadow-xs ${
                      isRecording
                        ? "bg-red-600 hover:bg-red-700 text-white animate-pulse"
                        : "bg-slate-900 hover:bg-slate-800 text-white"
                    }`}
                  >
                    {isRecording ? (
                      <>
                        <Square className="w-3.5 h-3.5" />
                        <span>Stop {formatSeconds(recordSeconds)}</span>
                      </>
                    ) : (
                      <>
                        <Mic className="w-3.5 h-3.5" />
                        <span>Voice SOS</span>
                      </>
                    )}
                  </button>
                </div>

                {micError && (
                  <p className="text-[10px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                    {micError}
                  </p>
                )}

                {audioDataUrl && !isRecording && (
                  <div className="flex items-center justify-between gap-2 bg-white border border-emerald-200 rounded-lg px-2.5 py-1.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                      <span className="text-[11px] font-semibold text-emerald-900 truncate">
                        Voice SOS ({formatSeconds(Math.max(1, recordSeconds))})
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <audio
                        controls
                        src={audioDataUrl}
                        className="h-6 max-w-[125px]"
                      />
                      <button
                        type="button"
                        onClick={() => setAudioDataUrl(null)}
                        className="p-1 text-slate-400 hover:text-red-600 transition cursor-pointer"
                        aria-label="Remove voice recording"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}

                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional note in any language (e.g. elderly person with us)"
                  className="w-full text-xs px-2.5 py-2 rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {/* Compact Street Name + GPS / Map Pin */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="street-name-input"
                    className="text-xs font-bold text-slate-800"
                  >
                    Street &amp; GPS Pin
                  </label>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={handleDetectGps}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-bold transition cursor-pointer"
                    >
                      {gpsStatus === "locating" ? (
                        <Loader2 className="w-3 h-3 animate-spin text-blue-600" />
                      ) : (
                        <LocateFixed className="w-3 h-3 text-blue-600" />
                      )}
                      <span>GPS</span>
                    </button>
                    <button
                      type="button"
                      onClick={openMapPinPicker}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 text-[10px] font-bold transition cursor-pointer"
                    >
                      <MapPin className="w-3 h-3" />
                      <span>Pin on Map</span>
                    </button>
                  </div>
                </div>

                <input
                  id="street-name-input"
                  type="text"
                  value={streetName}
                  onChange={(e) => setStreetName(e.target.value)}
                  placeholder="Street or landmark name"
                  className="w-full text-xs px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 bg-slate-50/70"
                />

                <div className="flex items-center justify-between text-[10px] text-slate-500 px-0.5">
                  <span className="inline-flex items-center gap-1 truncate">
                    <Navigation className="w-3 h-3 text-sky-600 shrink-0" />
                    <span className="truncate">
                      {gpsStatus === "locked"
                        ? `GPS locked (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})`
                        : gpsStatus === "pinned"
                        ? `Map pin (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})`
                        : `Sector (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})`}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowLocationExtras((v) => !v)}
                    className="text-blue-600 hover:underline font-semibold shrink-0 cursor-pointer ml-2"
                  >
                    {showLocationExtras ? "Hide city" : "+ City"}
                  </button>
                </div>

                {showLocationExtras && (
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="City or district (optional, auto-detected)"
                    className="w-full text-xs px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 bg-slate-50/70"
                  />
                )}
              </div>

              {/* Optional Aid Chips */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800">
                    Need Help?{" "}
                    <span className="font-normal text-slate-500">(Optional)</span>
                  </span>
                  {(preAidNeeded || preAidCategories.length > 0) && (
                    <button
                      type="button"
                      onClick={() => {
                        setPreAidNeeded(false);
                        setPreAidCategories([]);
                      }}
                      className="text-[10px] font-bold text-rose-600 hover:underline cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  {AID_CATEGORY_OPTIONS.map((opt) => {
                    const selected = preAidCategories.includes(opt.id);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => togglePreAidCategory(opt.id)}
                        className={`px-2.5 py-2 rounded-xl border text-left transition cursor-pointer flex items-center justify-between gap-1.5 ${
                          selected
                            ? "bg-rose-50 border-rose-400 text-rose-900 ring-1 ring-rose-300"
                            : "bg-slate-50/70 border-slate-200 text-slate-700 hover:bg-slate-100"
                        }`}
                      >
                        <span className="text-[11px] font-bold truncate">
                          {opt.label}
                        </span>
                        {selected && (
                          <Check className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {submitError && (
                <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-[11px] text-red-800 font-medium">
                  {submitError}
                </div>
              )}

              {/* Prominent Full-Width Primary Button */}
              <button
                type="submit"
                disabled={submitting || resizingImage || !imageDataUrl}
                className="w-full py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-extrabold shadow-md shadow-blue-600/20 inline-flex items-center justify-center gap-2 transition cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Analyzing Street Depth...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    <span>Analyze Street Flood</span>
                  </>
                )}
              </button>
            </form>
          </main>
        )}

        {/* ---------- TAB 2: ASSESSMENT (STATUS) ---------- */}
        {activeTab === "assessment" && (
          <main className="flex-1 min-h-0 overflow-y-auto px-3.5 py-3 space-y-3">
            {!activeReport ? (
              <div className="h-full flex flex-col items-center justify-center text-center px-4 py-8">
                <div className="w-14 h-14 rounded-3xl bg-sky-100 text-sky-700 flex items-center justify-center mb-3">
                  <Droplets className="w-7 h-7" />
                </div>
                <h2 className="text-base font-extrabold text-slate-900">
                  No Street Assessment Yet
                </h2>
                <p className="text-xs text-slate-500 mt-1 max-w-[260px] leading-relaxed">
                  Snap a street flood photo to get instant depth estimates, vehicle passability, and local safety guidance.
                </p>
                <button
                  type="button"
                  onClick={startNewReport}
                  className="mt-4 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm transition cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  <span>Snap Street Photo</span>
                </button>
              </div>
            ) : (
              <>
                {/* Optional Switcher if Resident submitted multiple reports */}
                {myReports.length > 1 && (
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                    {myReports.slice(0, 5).map((rpt, idx) => (
                      <button
                        key={rpt.id}
                        type="button"
                        onClick={() => setActiveReportId(rpt.id)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 border transition cursor-pointer ${
                          activeReport.id === rpt.id
                            ? "bg-slate-900 text-white border-slate-900"
                            : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
                        }`}
                      >
                        #{myReports.length - idx} · {rpt.publicLocation.streetName}
                      </button>
                    ))}
                  </div>
                )}

                {/* 1-Tap Low-Confidence Depth Check */}
                {activeReport.visionAssessment.needsUserAnchorTap && (
                  <section className="rounded-2xl bg-amber-50 border-2 border-amber-300 p-3.5 space-y-2.5 shadow-xs">
                    <div className="flex items-start gap-2">
                      <Ruler className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                      <div>
                        <h3 className="text-xs font-extrabold text-amber-950">
                          Quick 1-Tap Depth Confirmation
                        </h3>
                        <p className="text-[11px] text-amber-900/90 mt-0.5 leading-snug">
                          Tap the closest water level to sharpen passability for neighbours:
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5">
                      {ANCHOR_TAP_OPTIONS.map((opt) => {
                        const isLoading = tappingAnchor === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            disabled={tappingAnchor !== null}
                            onClick={() => void handleAnchorTap(opt.id)}
                            className="py-2.5 px-3 rounded-xl bg-white hover:bg-amber-100/70 border border-amber-300 text-left shadow-xs transition cursor-pointer disabled:opacity-60"
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-extrabold text-slate-900">
                                {opt.title}
                              </span>
                              {isLoading && (
                                <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-700" />
                              )}
                            </div>
                            <div className="text-[10px] font-semibold text-amber-800 mt-0.5">
                              {opt.sub}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                )}

                {/* Multilingual Voice SOS & Native Audio Guidance Player */}
                {activeReport.voiceSos && (
                  <section className="rounded-2xl bg-indigo-950 text-white p-3.5 shadow-sm space-y-2.5 border border-indigo-800">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-7 h-7 rounded-lg bg-indigo-500/25 border border-indigo-400/40 flex items-center justify-center shrink-0">
                          <Volume2 className="w-3.5 h-3.5 text-indigo-200" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-xs font-extrabold leading-none truncate">
                            Voice SOS Guidance
                          </h3>
                          <p className="text-[10px] text-indigo-200 mt-0.5 truncate">
                            {activeReport.voiceSos.detectedLanguage}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase shrink-0 ${
                          activeReport.voiceSos.urgency === "CRITICAL"
                            ? "bg-red-500 text-white"
                            : activeReport.voiceSos.urgency === "HIGH"
                            ? "bg-amber-400 text-slate-950"
                            : "bg-indigo-500/40 text-indigo-100"
                        }`}
                      >
                        {activeReport.voiceSos.urgency}
                      </span>
                    </div>

                    <div className="rounded-xl bg-white/10 border border-white/15 p-3 space-y-2.5">
                      <p className="text-xs font-semibold leading-relaxed text-white">
                        {activeReport.voiceSos.spokenGuidanceNative}
                      </p>

                      {activeReport.voiceSos.ttsAudioDataUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            if (isPlayingGuidance) {
                              stopGuidanceAudio();
                            } else if (activeReport.voiceSos?.ttsAudioDataUrl) {
                              playGuidanceAudio(
                                activeReport.voiceSos.ttsAudioDataUrl
                              );
                            }
                          }}
                          className="w-full py-2 px-3 rounded-xl bg-white text-indigo-950 hover:bg-indigo-50 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                        >
                          {isPlayingGuidance ? (
                            <>
                              <VolumeX className="w-4 h-4 text-indigo-700" />
                              <span>Stop Spoken Guidance</span>
                            </>
                          ) : (
                            <>
                              <Volume2 className="w-4 h-4 text-indigo-700" />
                              <span>
                                Play Audio ({activeReport.voiceSos.detectedLanguage})
                              </span>
                            </>
                          )}
                        </button>
                      )}
                    </div>

                    <div className="space-y-1.5 text-[11px]">
                      <div className="rounded-xl bg-indigo-900/60 px-2.5 py-2 border border-indigo-800/80">
                        <span className="text-[10px] font-bold uppercase tracking-wide text-indigo-300 block">
                          What You Said
                        </span>
                        <p className="text-indigo-50 mt-0.5">
                          {activeReport.voiceSos.originalTranscript}
                        </p>
                      </div>

                      <div className="rounded-xl bg-indigo-900/40 px-2.5 py-2 border border-indigo-800/70">
                        <span className="text-[10px] font-bold uppercase tracking-wide text-indigo-300 block">
                          English Summary
                        </span>
                        <p className="text-indigo-50 mt-0.5">
                          {activeReport.voiceSos.englishTranslation}
                        </p>
                      </div>

                      {activeReport.voiceSos.localTranslation &&
                        activeReport.voiceSos.localTranslation
                          .trim()
                          .toLowerCase() !==
                          activeReport.voiceSos.englishTranslation
                            .trim()
                            .toLowerCase() && (
                          <div className="rounded-xl bg-indigo-900/40 px-2.5 py-2 border border-indigo-800/70">
                            <span className="text-[10px] font-bold uppercase tracking-wide text-indigo-300 block">
                              Local ({activeReport.voiceSos.localLanguageName})
                            </span>
                            <p className="text-indigo-50 mt-0.5">
                              {activeReport.voiceSos.localTranslation}
                            </p>
                          </div>
                        )}
                    </div>
                  </section>
                )}

                {/* SEA Street Passability Card */}
                {(() => {
                  const trend = getTrendBadge(activeReport.corridorTrend);
                  const walk = getPedestrianStyle(
                    activeReport.visionAssessment.passability.pedestrian
                  );
                  const bike = getMotorbikeStyle(
                    activeReport.visionAssessment.passability.motorbike
                  );
                  const car = getSedanStyle(
                    activeReport.visionAssessment.passability.sedan
                  );

                  return (
                    <section className="rounded-2xl bg-white border border-slate-200 shadow-xs overflow-hidden">
                      {/* Photo Header with Depth & Trend Overlay */}
                      <div className="relative h-40 bg-slate-900 overflow-hidden">
                        {activeReport.imageDataUrl && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={activeReport.imageDataUrl}
                            alt={activeReport.publicLocation.streetName}
                            className="w-full h-full object-cover"
                          />
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/30 to-transparent" />

                        <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-950/75 text-emerald-300 text-[10px] font-bold backdrop-blur-xs border border-emerald-400/30">
                            <ShieldCheck className="w-3 h-3" />
                            Verified Assessment
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border shadow-xs ${trend.className}`}
                          >
                            {trend.label}
                          </span>
                        </div>

                        <div className="absolute bottom-2.5 left-3 right-3 flex items-end justify-between gap-2">
                          <div className="min-w-0 text-white">
                            <div className="text-[10px] text-sky-200 font-semibold flex items-center gap-1">
                              <MapPin className="w-3 h-3 shrink-0" />
                              <span className="truncate">
                                {activeReport.publicLocation.city} · ~75m Zone
                              </span>
                            </div>
                            <h2 className="text-base font-extrabold leading-tight truncate mt-0.5">
                              {activeReport.publicLocation.streetName}
                            </h2>
                            {activeReport.corridorReportCount > 1 && (
                              <p className="text-[10px] text-slate-200 mt-0.5">
                                {activeReport.corridorReportCount} reports on this corridor
                              </p>
                            )}
                          </div>

                          <div className="shrink-0 text-right bg-white/95 text-slate-950 rounded-xl px-2.5 py-1.5 shadow-md">
                            <div className="text-lg font-black leading-none">
                              {activeReport.visionAssessment.minDepthCm}–
                              {activeReport.visionAssessment.maxDepthCm}
                              <span className="text-[11px] font-bold text-blue-700 ml-0.5">
                                cm
                              </span>
                            </div>
                            <div className="text-[9px] font-bold text-slate-600 mt-0.5">
                              {activeReport.visionAssessment.severityLabel}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Passability Tiles & Details */}
                      <div className="p-3.5 space-y-3">
                        <div className="grid grid-cols-2 gap-2">
                          <div
                            className={`rounded-xl border px-2.5 py-2 flex items-center gap-2 ${walk.classes}`}
                          >
                            <Footprints className="w-4 h-4 shrink-0" />
                            <div className="min-w-0">
                              <div className="text-[9px] font-bold uppercase opacity-75">
                                Walk
                              </div>
                              <div className="text-xs font-extrabold truncate">
                                {walk.label}
                              </div>
                            </div>
                          </div>

                          <div
                            className={`rounded-xl border px-2.5 py-2 flex items-center gap-2 ${bike.classes}`}
                          >
                            <Bike className="w-4 h-4 shrink-0" />
                            <div className="min-w-0">
                              <div className="text-[9px] font-bold uppercase opacity-75">
                                Motorbike
                              </div>
                              <div className="text-xs font-extrabold truncate">
                                {bike.label}
                              </div>
                            </div>
                          </div>

                          <div
                            className={`rounded-xl border px-2.5 py-2 flex items-center gap-2 ${car.classes}`}
                          >
                            <Car className="w-4 h-4 shrink-0" />
                            <div className="min-w-0">
                              <div className="text-[9px] font-bold uppercase opacity-75">
                                Car / Sedan
                              </div>
                              <div className="text-xs font-extrabold truncate">
                                {car.label}
                              </div>
                            </div>
                          </div>

                          <div
                            className={`rounded-xl border px-2.5 py-2 flex items-center gap-2 ${
                              activeReport.visionAssessment.passability.boatOnly
                                ? "bg-red-600 text-white border-red-600"
                                : "bg-slate-50 text-slate-700 border-slate-200"
                            }`}
                          >
                            <Ship className="w-4 h-4 shrink-0" />
                            <div className="min-w-0">
                              <div
                                className={`text-[9px] font-bold uppercase ${
                                  activeReport.visionAssessment.passability.boatOnly
                                    ? "text-red-100"
                                    : "opacity-75"
                                }`}
                              >
                                Boat Only
                              </div>
                              <div className="text-xs font-extrabold truncate">
                                {activeReport.visionAssessment.passability.boatOnly
                                  ? "Rescue Craft Only"
                                  : "Not Required"}
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Visual Scale Anchors */}
                        {activeReport.visionAssessment.anchorsDetected.length > 0 && (
                          <div className="space-y-1">
                            <h4 className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                              Detected Scale Reference
                            </h4>
                            <div className="flex flex-wrap gap-1">
                              {activeReport.visionAssessment.anchorsDetected.map(
                                (anchor, idx) => (
                                  <span
                                    key={`${anchor}-${idx}`}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-[10px] font-semibold text-slate-700"
                                  >
                                    <Waves className="w-3 h-3 text-sky-600 shrink-0" />
                                    {anchor}
                                  </span>
                                )
                              )}
                            </div>
                          </div>
                        )}

                        {/* Observed Hazards */}
                        {activeReport.visionAssessment.hazards.length > 0 && (
                          <div className="rounded-xl bg-amber-50/90 border border-amber-200 p-2.5 space-y-1">
                            <h4 className="text-[10px] font-extrabold uppercase tracking-wide text-amber-900 flex items-center gap-1">
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                              Street Hazards Detected
                            </h4>
                            <ul className="space-y-0.5">
                              {activeReport.visionAssessment.hazards.map((h, i) => (
                                <li
                                  key={`${h}-${i}`}
                                  className="text-[11px] text-amber-950 font-medium flex items-start gap-1.5"
                                >
                                  <span className="text-amber-600 font-bold">•</span>
                                  <span>{h}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {/* Safety Guidance Bullets */}
                        {activeReport.visionAssessment.residentSafetyBullets.length >
                          0 && (
                          <div className="space-y-1">
                            <h4 className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                              Recommended Safety Steps
                            </h4>
                            <ul className="space-y-1">
                              {activeReport.visionAssessment.residentSafetyBullets.map(
                                (bullet, idx) => (
                                  <li
                                    key={`${bullet}-${idx}`}
                                    className="text-[11px] text-slate-700 leading-relaxed flex items-start gap-1.5"
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                                    <span>{bullet}</span>
                                  </li>
                                )
                              )}
                            </ul>
                          </div>
                        )}

                        {/* Privacy Shield Actions */}
                        {activeReport.safetyDecision.privacyActions.length > 0 && (
                          <div className="text-[10px] text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-2.5 py-1.5 flex items-center gap-1.5">
                            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            <span>
                              Safety Shield:{" "}
                              {activeReport.safetyDecision.privacyActions.join(" · ")}
                            </span>
                          </div>
                        )}

                        {/* Two-Button Action Bar */}
                        <div className="grid grid-cols-2 gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => setShowShareModal(true)}
                            className="py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer shadow-xs"
                          >
                            <Share2 className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                            <span className="truncate">Share Flood Card</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setShowHotlineSheet(true)}
                            className="py-2.5 px-3 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 text-red-800 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                          >
                            <PhoneCall className="w-3.5 h-3.5 text-red-600 shrink-0" />
                            <span className="truncate">Official Hotline Brief</span>
                          </button>
                        </div>
                      </div>
                    </section>
                  );
                })()}

                {/* Snap New Photo Link */}
                <div className="text-center pb-1">
                  <button
                    type="button"
                    onClick={startNewReport}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold text-blue-700 hover:bg-blue-50 transition cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Snap New Photo</span>
                  </button>
                </div>
              </>
            )}
          </main>
        )}

        {/* ---------- TAB 3: FULL-VIEWPORT LIVE MAP ---------- */}
        {activeTab === "map" && (
          <main className="flex-1 min-h-0 relative flex flex-col overflow-hidden">
            <div className="flex-1 min-h-0 w-full h-full relative">
              <FloodGoogleMap
                reports={reports}
                usePreciseCoordinates={false}
                userCenter={coords}
                onPickLocation={handlePickLocation}
                selectedReportId={selectedMapReportId}
                onSelectReport={(r) => setSelectedMapReportId(r.id)}
                heightClassName="h-full"
              />

              {/* Floating Top Pill */}
              <div className="absolute top-3 inset-x-3 z-10 pointer-events-none flex items-center justify-between gap-2">
                {pickingOnMap ? (
                  <div className="pointer-events-auto w-full px-3 py-2 rounded-2xl bg-blue-600 text-white shadow-lg flex items-center justify-between gap-2">
                    <span className="text-xs font-bold truncate">
                      Tap map to set your street pin
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setPickingOnMap(false);
                        setActiveTab("report");
                      }}
                      className="px-2.5 py-1 rounded-xl bg-white text-blue-700 text-[11px] font-extrabold shrink-0 cursor-pointer"
                    >
                      Use Pin
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="pointer-events-auto bg-white/95 backdrop-blur-xs border border-slate-200 shadow-md rounded-full px-3 py-1.5 flex items-center gap-1.5 text-[11px] font-bold text-slate-800">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                      <span>
                        {reports.length}{" "}
                        {reports.length === 1 ? "street pin" : "street pins"} · ~75m
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={handleDetectGps}
                      className="pointer-events-auto bg-white/95 backdrop-blur-xs border border-slate-200 shadow-md rounded-full px-2.5 py-1.5 inline-flex items-center gap-1 text-[11px] font-bold text-blue-700 hover:bg-blue-50 transition cursor-pointer"
                    >
                      {gpsStatus === "locating" ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <LocateFixed className="w-3.5 h-3.5" />
                      )}
                      <span>GPS</span>
                    </button>
                  </>
                )}
              </div>

              {/* Floating Bottom Card: Inspected Street Report OR Confirm Pin Pill */}
              <div className="absolute bottom-3 inset-x-3 z-10 pointer-events-none">
                {selectedMapReport ? (
                  (() => {
                    const tr = getTrendBadge(selectedMapReport.corridorTrend);
                    const isMine =
                      session && selectedMapReport.reporterId === session.userId;
                    return (
                      <div className="pointer-events-auto bg-white/95 backdrop-blur-md rounded-2xl border border-slate-200 shadow-xl p-3 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <h3 className="text-xs font-extrabold text-slate-900 truncate">
                                {selectedMapReport.publicLocation.streetName}
                              </h3>
                              <span
                                className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full border shrink-0 ${tr.className}`}
                              >
                                {tr.label}
                              </span>
                            </div>
                            <p className="text-[11px] font-bold text-slate-700 mt-0.5">
                              {selectedMapReport.visionAssessment.minDepthCm}–
                              {selectedMapReport.visionAssessment.maxDepthCm} cm ·{" "}
                              <span className="font-semibold text-slate-500">
                                {selectedMapReport.visionAssessment.severityLabel}
                              </span>
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setSelectedMapReportId(null)}
                            className="p-1 rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                            aria-label="Close street preview"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="text-[11px] text-slate-600 flex items-center justify-between gap-2 pt-0.5 border-t border-slate-100">
                          <span className="truncate">
                            Bike:{" "}
                            <strong>
                              {selectedMapReport.visionAssessment.passability.motorbike}
                            </strong>{" "}
                            · Car:{" "}
                            <strong>
                              {selectedMapReport.visionAssessment.passability.sedan}
                            </strong>
                          </span>

                          {isMine && (
                            <button
                              type="button"
                              onClick={() => {
                                setActiveReportId(selectedMapReport.id);
                                setActiveTab("assessment");
                              }}
                              className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[10px] font-bold shrink-0 cursor-pointer"
                            >
                              View Status
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })()
                ) : (
                  <div className="pointer-events-auto bg-slate-900/90 text-white backdrop-blur-xs rounded-2xl shadow-lg px-3 py-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <MapPin className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold leading-tight truncate">
                          {gpsStatus === "pinned"
                            ? "Custom pin placed"
                            : "Tap map to adjust pin"}
                        </div>
                        <div className="text-[10px] text-slate-300 font-mono">
                          {coords.lat.toFixed(4)}, {coords.lng.toFixed(4)}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setPickingOnMap(false);
                        setActiveTab("report");
                      }}
                      className="px-3 py-1.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-white text-[11px] font-extrabold shrink-0 transition cursor-pointer"
                    >
                      Confirm Pin
                    </button>
                  </div>
                )}
              </div>
            </div>
          </main>
        )}

        {/* ---------- TAB 4: HELP & PROTECTED CHAT ---------- */}
        {activeTab === "help" && (
          <main className="flex-1 min-h-0 overflow-y-auto px-3.5 py-3 space-y-3">
            {/* Quick 1-Tap "I Need Help" Category Toggles */}
            <section className="rounded-2xl bg-white border border-slate-200 shadow-xs p-3.5 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-rose-50 text-rose-600 border border-rose-200 flex items-center justify-center shrink-0">
                    <HeartHandshake className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-xs font-extrabold text-slate-900 leading-tight">
                      Community Neighbour Help
                    </h2>
                    <p className="text-[10px] text-slate-500 truncate mt-0.5">
                      Free, protected, auto-translated local aid
                    </p>
                  </div>
                </div>

                {activeReport ? (
                  <button
                    type="button"
                    disabled={updatingAid}
                    onClick={() =>
                      void handleUpdatePostAid(
                        !activeReport.aidRequest.needed,
                        activeReport.aidRequest.needed
                          ? []
                          : activeReport.aidRequest.categories
                      )
                    }
                    className={`px-3 py-1.5 rounded-full text-[11px] font-extrabold border transition shrink-0 cursor-pointer disabled:opacity-60 ${
                      activeReport.aidRequest.needed
                        ? "bg-rose-600 text-white border-rose-600"
                        : "bg-slate-100 text-slate-800 border-slate-200 hover:bg-slate-200"
                    }`}
                  >
                    {updatingAid
                      ? "Saving..."
                      : activeReport.aidRequest.needed
                      ? "Help Active"
                      : "I Need Help"}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      const next = !preAidNeeded;
                      setPreAidNeeded(next);
                      if (!next) setPreAidCategories([]);
                    }}
                    className={`px-3 py-1.5 rounded-full text-[11px] font-extrabold border transition shrink-0 cursor-pointer ${
                      preAidNeeded || preAidCategories.length > 0
                        ? "bg-rose-600 text-white border-rose-600"
                        : "bg-slate-100 text-slate-800 border-slate-200 hover:bg-slate-200"
                    }`}
                  >
                    {preAidNeeded || preAidCategories.length > 0
                      ? "Selected"
                      : "I Need Help"}
                  </button>
                )}
              </div>

              {activeReport && (
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                      getAidStatusBadge(activeReport).classes
                    }`}
                  >
                    {getAidStatusBadge(activeReport).label}
                  </span>
                  <span className="text-[10px] text-slate-500">
                    1-tap to update needs
                  </span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-1.5">
                {AID_CATEGORY_OPTIONS.map((opt) => {
                  const isSelected = activeReport
                    ? activeReport.aidRequest.categories.includes(opt.id)
                    : preAidCategories.includes(opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={updatingAid}
                      onClick={() => {
                        if (activeReport) {
                          handleTogglePostAidCategory(opt.id);
                        } else {
                          togglePreAidCategory(opt.id);
                        }
                      }}
                      className={`px-2.5 py-2 rounded-xl border text-left transition cursor-pointer disabled:opacity-60 ${
                        isSelected
                          ? "bg-rose-50 border-rose-400 text-rose-950 ring-1 ring-rose-300"
                          : "bg-slate-50/70 border-slate-200 text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      <div className="text-[11px] font-bold flex items-center justify-between gap-1">
                        <span className="truncate">{opt.label}</span>
                        {isSelected && (
                          <Check className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                        )}
                      </div>
                      <div className="text-[10px] text-slate-500 truncate mt-0.5">
                        {opt.shortDesc}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Protected Neighbour Chat OR Calm Waiting / Emergency Dial Card */}
            {session && activeThread ? (
              <section className="space-y-2">
                {myThreads.length > 1 && (
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                    {myThreads.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setSelectedThreadId(t.id)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 transition cursor-pointer ${
                          activeThread.id === t.id
                            ? "bg-slate-900 text-white"
                            : "bg-white border border-slate-200 text-slate-600"
                        }`}
                      >
                        {t.helperName.split(" ")[0]}
                      </button>
                    ))}
                  </div>
                )}

                <ProtectedAidChat
                  thread={activeThread}
                  messages={messages}
                  session={session}
                />
              </section>
            ) : activeReport &&
              (activeReport.aidRequest.status === "OPEN" ||
                activeReport.aidRequest.needed) ? (
              <section className="rounded-2xl bg-white border border-sky-200 shadow-xs p-4 space-y-3">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-sky-50 border border-sky-200 text-sky-600 flex items-center justify-center shrink-0">
                    <MessageCircle className="w-5 h-5 animate-pulse" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-sm font-extrabold text-slate-900">
                      Waiting for nearby neighbour helper...
                    </h3>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Your request is live to verified neighbours in your ~75m street zone. A protected, auto-translated chat will open right here once someone connects.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <a
                    href={`tel:${extractPrimaryDialNumber(
                      activeReport.regionalBrief.emergencyNumber
                    )}`}
                    className="py-2.5 px-3 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-xs transition"
                  >
                    <PhoneCall className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">
                      Dial {activeReport.regionalBrief.emergencyNumber}
                    </span>
                  </a>
                  <button
                    type="button"
                    onClick={() => setShowHotlineSheet(true)}
                    className="py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Hotline Brief</span>
                  </button>
                </div>
              </section>
            ) : (
              <section className="rounded-2xl bg-white border border-slate-200 shadow-xs p-4 space-y-3 text-center">
                <div className="w-11 h-11 rounded-2xl bg-slate-100 text-slate-600 flex items-center justify-center mx-auto">
                  <MessageCircle className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm font-extrabold text-slate-900">
                    {activeReport
                      ? "Tap Any Help Category Above"
                      : "Snap a Street Photo to Request Local Help"}
                  </h3>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    {activeReport
                      ? "Let nearby neighbours know if you need water, medication, safe transport, or local translation."
                      : "Share a quick flood photo first so nearby helpers know your street conditions and ~75m zone."}
                  </p>
                </div>

                <div className="flex flex-col gap-2 pt-1">
                  {!activeReport && (
                    <button
                      type="button"
                      onClick={() => setActiveTab("report")}
                      className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                    >
                      <Camera className="w-4 h-4" />
                      <span>Go to Street Report</span>
                    </button>
                  )}

                  <a
                    href={`tel:${extractPrimaryDialNumber(
                      activeReport?.regionalBrief.emergencyNumber || "995"
                    )}`}
                    className="w-full py-2.5 px-4 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition"
                  >
                    <PhoneCall className="w-3.5 h-3.5" />
                    <span>
                      Emergency Dial (
                      {activeReport?.regionalBrief.emergencyNumber || "995"})
                    </span>
                  </a>
                </div>
              </section>
            )}
          </main>
        )}

        {/* ============================================================ */}
        {/* 3. STICKY NATIVE-STYLE BOTTOM SHORTCUT BAR (`h-16 shrink-0`)  */}
        {/* ============================================================ */}
        <nav
          aria-label="Primary navigation"
          className="h-16 shrink-0 bg-white border-t border-slate-200 grid grid-cols-4 z-30"
        >
          {/* Tab 1: Report */}
          <button
            type="button"
            onClick={() => {
              setPickingOnMap(false);
              setActiveTab("report");
            }}
            className="flex flex-col items-center justify-center gap-1 relative cursor-pointer transition select-none"
          >
            <div
              className={`px-3.5 py-1 rounded-full transition relative ${
                activeTab === "report"
                  ? "bg-blue-100 text-blue-700"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <Camera className="w-4 h-4" />
            </div>
            <span
              className={`text-[10px] leading-none ${
                activeTab === "report"
                  ? "font-extrabold text-blue-700"
                  : "font-semibold text-slate-500"
              }`}
            >
              Report
            </span>
          </button>

          {/* Tab 2: Status (Assessment) */}
          <button
            type="button"
            onClick={() => {
              setPickingOnMap(false);
              setActiveTab("assessment");
            }}
            className="flex flex-col items-center justify-center gap-1 relative cursor-pointer transition select-none"
          >
            <div
              className={`px-3.5 py-1 rounded-full transition relative ${
                activeTab === "assessment"
                  ? "bg-blue-100 text-blue-700"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <Droplets className="w-4 h-4" />
              {activeReport && (
                <span
                  className={`absolute top-0.5 right-2 w-2 h-2 rounded-full ring-2 ring-white ${
                    activeReport.visionAssessment.needsUserAnchorTap
                      ? "bg-amber-500 animate-pulse"
                      : "bg-emerald-500"
                  }`}
                />
              )}
            </div>
            <span
              className={`text-[10px] leading-none ${
                activeTab === "assessment"
                  ? "font-extrabold text-blue-700"
                  : "font-semibold text-slate-500"
              }`}
            >
              Status
            </span>
          </button>

          {/* Tab 3: Map */}
          <button
            type="button"
            onClick={() => setActiveTab("map")}
            className="flex flex-col items-center justify-center gap-1 relative cursor-pointer transition select-none"
          >
            <div
              className={`px-3.5 py-1 rounded-full transition relative ${
                activeTab === "map"
                  ? "bg-blue-100 text-blue-700"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <MapPin className="w-4 h-4" />
              {reports.length > 0 && (
                <span className="absolute -top-0.5 right-1 min-w-[16px] h-4 px-1 rounded-full bg-sky-600 text-white text-[9px] font-extrabold flex items-center justify-center ring-2 ring-white">
                  {reports.length > 99 ? "99+" : reports.length}
                </span>
              )}
            </div>
            <span
              className={`text-[10px] leading-none ${
                activeTab === "map"
                  ? "font-extrabold text-blue-700"
                  : "font-semibold text-slate-500"
              }`}
            >
              Map
            </span>
          </button>

          {/* Tab 4: Help Chat */}
          <button
            type="button"
            onClick={() => {
              setPickingOnMap(false);
              setActiveTab("help");
            }}
            className="flex flex-col items-center justify-center gap-1 relative cursor-pointer transition select-none"
          >
            <div
              className={`px-3.5 py-1 rounded-full transition relative ${
                activeTab === "help"
                  ? "bg-blue-100 text-blue-700"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <MessageCircle className="w-4 h-4" />
              {unreadChatCount > 0 ? (
                <span className="absolute -top-0.5 right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[9px] font-extrabold flex items-center justify-center ring-2 ring-white">
                  {unreadChatCount > 9 ? "9+" : unreadChatCount}
                </span>
              ) : myThreads.length > 0 ? (
                <span className="absolute top-0.5 right-2 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-white animate-pulse" />
              ) : activeReport?.aidRequest.needed ? (
                <span className="absolute top-0.5 right-2 w-2 h-2 rounded-full bg-amber-500 ring-2 ring-white" />
              ) : null}
            </div>
            <span
              className={`text-[10px] leading-none ${
                activeTab === "help"
                  ? "font-extrabold text-blue-700"
                  : "font-semibold text-slate-500"
              }`}
            >
              Help Chat
            </span>
          </button>
        </nav>

        {/* ============================================================ */}
        {/* OFFICIAL HOTLINE BRIEF EXPANDABLE SHEET / MODAL               */}
        {/* ============================================================ */}
        {showHotlineSheet && activeReport && (
          <div
            className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-3"
            role="dialog"
            aria-modal="true"
            aria-label="Official Hotline Brief"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowHotlineSheet(false);
            }}
          >
            <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-100 flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-blue-700">
                    Official Emergency &amp; Civic Brief
                  </span>
                  <h2 className="text-sm font-extrabold text-slate-900 truncate mt-0.5">
                    {activeReport.regionalBrief.agencyName}
                  </h2>
                  <p className="text-[11px] text-slate-500 truncate">
                    {activeReport.regionalBrief.civicChannelLabel}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowHotlineSheet(false)}
                  className="p-1.5 rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition cursor-pointer shrink-0"
                  aria-label="Close hotline brief"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 space-y-3">
                <a
                  href={`tel:${extractPrimaryDialNumber(
                    activeReport.regionalBrief.emergencyNumber
                  )}`}
                  className="w-full py-3 px-4 rounded-2xl bg-red-600 hover:bg-red-700 text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-sm transition"
                >
                  <PhoneCall className="w-4 h-4" />
                  <span>Call {activeReport.regionalBrief.emergencyNumber}</span>
                </a>

                <pre className="text-[11px] font-mono leading-relaxed text-slate-700 bg-slate-50 border border-slate-200 rounded-2xl p-3 max-h-48 overflow-y-auto whitespace-pre-wrap break-words">
                  {activeReport.regionalBrief.formattedBriefText}
                </pre>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void handleCopyCivicBrief(
                        activeReport.regionalBrief.formattedBriefText
                      )
                    }
                    className="py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    {copiedBrief ? (
                      <>
                        <Check className="w-4 h-4 text-emerald-600" />
                        <span className="text-emerald-700">Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" />
                        <span>Copy Brief</span>
                      </>
                    )}
                  </button>

                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(
                      activeReport.regionalBrief.formattedBriefText
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>WhatsApp Brief</span>
                  </a>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Shareable Social Flood Card Modal */}
        {showShareModal && activeReport && (
          <SocialFloodCardModal
            report={activeReport}
            onClose={() => setShowShareModal(false)}
          />
        )}
      </div>
    </div>
  );
}
