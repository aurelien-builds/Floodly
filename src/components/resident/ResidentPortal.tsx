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

const DEFAULT_COORDS = { lat: 1.3048, lng: 103.8318 };
const DEFAULT_STREET = "Current Street Sector";

const AID_CATEGORY_OPTIONS: Array<{
  id: AidCategory;
  label: string;
  shortDesc: string;
}> = [
  { id: "MEDICAL", label: "Medical", shortDesc: "Medication or injury" },
  { id: "FOOD_WATER", label: "Food & Water", shortDesc: "Clean drinking water" },
  { id: "EVACUATION", label: "Evacuation", shortDesc: "Need safe transport" },
  { id: "TRANSLATION", label: "Translation", shortDesc: "Local language help" },
];

const ANCHOR_TAP_OPTIONS: Array<{
  id: LowConfidenceDepthTap;
  title: string;
  sub: string;
}> = [
  { id: "ANKLE", title: "Ankle", sub: "~12 cm" },
  { id: "SCOOTER", title: "Scooter Footboard", sub: "~28 cm" },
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
      label: "Walk with Caution",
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
  const [showIntakeForm, setShowIntakeForm] = useState(true);

  // Post-upload interactive states
  const [tappingAnchor, setTappingAnchor] =
    useState<LowConfidenceDepthTap | null>(null);
  const [updatingAid, setUpdatingAid] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [copiedBrief, setCopiedBrief] = useState(false);
  const [isPlayingGuidance, setIsPlayingGuidance] = useState(false);
  const guidanceAudioRef = useRef<HTMLAudioElement | null>(null);

  // Map & thread UI state
  const [pickingOnMap, setPickingOnMap] = useState(false);
  const [selectedMapReportId, setSelectedMapReportId] = useState<string | null>(
    null
  );
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null);
  const mapSectionRef = useRef<HTMLElement | null>(null);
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

  // Live synced active report
  const activeReport = useMemo<FloodReport | null>(() => {
    if (activeReportId) {
      const liveMatch = reports.find((r) => r.id === activeReportId);
      if (liveMatch) return liveMatch;
      if (localReportFallback && localReportFallback.id === activeReportId) {
        return localReportFallback;
      }
    }
    return null;
  }, [activeReportId, reports, localReportFallback]);

  // Reports authored by this resident tab
  const myReports = useMemo(() => {
    if (!session) return [];
    return reports.filter((r) => r.reporterId === session.userId);
  }, [reports, session]);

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
    setPickingOnMap(false);
  }

  function scrollToMapPicker() {
    setPickingOnMap(true);
    mapSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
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
        "Microphone access was denied or unavailable. You can still type a note in any language."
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
      setShowIntakeForm(false);

      // Clear media inputs for clean next report while keeping street/location handy
      setImageDataUrl(null);
      setAudioDataUrl(null);
      setNotes("");
      setPreAidNeeded(false);
      setPreAidCategories([]);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }

      // Gently auto-play spoken native guidance if available (user can always replay with 1 tap)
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
    setShowIntakeForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const showLifeSafetyBanner =
    activeReport &&
    (activeReport.safetyDecision.verdict === "ALLOW_WITH_WARNING" ||
      Boolean(activeReport.safetyDecision.reporterDangerWarning));

  return (
    <div className="min-h-screen bg-gradient-to-b from-sky-50/70 via-slate-50 to-slate-100 text-slate-900 pb-16">
      {/* Compact Sticky Mobile Header */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-xl mx-auto px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-sky-500 to-blue-700 text-white flex items-center justify-center shadow-sm shrink-0">
              <Droplets className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base font-extrabold tracking-tight text-slate-900 leading-none">
                Floodly
              </h1>
              <p className="text-[11px] text-slate-500 font-medium mt-0.5 truncate">
                Street Safety & Community Aid
              </p>
            </div>
          </div>

          {/* Per-Tab Resident Identity Pill */}
          <button
            type="button"
            onClick={() => setProfileOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-100 hover:bg-slate-200/80 border border-slate-200 text-xs font-semibold text-slate-800 transition max-w-[58%] cursor-pointer"
            title="Edit your display name & language"
          >
            <User className="w-3.5 h-3.5 text-blue-600 shrink-0" />
            <span className="truncate">
              {session ? session.displayName : "Resident"}
            </span>
            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-white text-slate-600 border border-slate-200 shrink-0 hidden sm:inline">
              {session ? session.preferredLanguage.split(" ")[0] : "EN"}
            </span>
            {profileOpen ? (
              <ChevronUp className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            )}
          </button>
        </div>

        {/* Inline Compact Identity & Language Drawer */}
        {profileOpen && (
          <form
            onSubmit={handleSaveProfile}
            className="max-w-xl mx-auto px-4 pb-3.5 pt-1 border-t border-slate-100 bg-white space-y-2.5"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Your Name (shown to neighbours if you request help)
                </label>
                <input
                  type="text"
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  placeholder="e.g. Kenji (Tourist)"
                  className="w-full text-sm px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 bg-slate-50"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Preferred Language
                </label>
                <div className="relative">
                  <Globe className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <select
                    value={langDraft}
                    onChange={(e) => setLangDraft(e.target.value)}
                    className="w-full text-sm pl-9 pr-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 bg-slate-50"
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
              <span className="text-[11px] text-slate-500">
                No login required · Private to this browser tab
              </span>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition cursor-pointer"
              >
                Save Profile
              </button>
            </div>
          </form>
        )}
      </header>

      <main className="max-w-xl mx-auto px-4 pt-4 space-y-5">
        {/* Quick View Switcher when Resident already has an active report */}
        {(activeReport || myReports.length > 0) && (
          <div className="flex items-center justify-between gap-2 bg-white p-1.5 rounded-2xl border border-slate-200 shadow-xs">
            <button
              type="button"
              onClick={() => {
                if (!activeReport && myReports.length > 0) {
                  setActiveReportId(myReports[0].id);
                }
                setShowIntakeForm(false);
              }}
              className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition cursor-pointer flex items-center justify-center gap-1.5 ${
                !showIntakeForm
                  ? "bg-slate-900 text-white shadow-xs"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>My Street Assessment</span>
            </button>

            <button
              type="button"
              onClick={startNewReport}
              className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition cursor-pointer flex items-center justify-center gap-1.5 ${
                showIntakeForm
                  ? "bg-blue-600 text-white shadow-xs"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Snap New Alert</span>
            </button>
          </div>
        )}

        {/* Calm Blocked Upload Card */}
        {blockedDecision && (
          <section className="rounded-3xl bg-white border-2 border-amber-300 shadow-sm p-5 space-y-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h2 className="text-sm font-extrabold text-slate-900">
                  Photo Not Published to Street Map
                </h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {blockedDecision.reason}
                </p>
              </div>
            </div>
            <div className="pt-1 flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-500">
                Safety Shield keeps local flood alerts accurate for everyone.
              </span>
              <button
                type="button"
                onClick={() => {
                  setBlockedDecision(null);
                  setImageDataUrl(null);
                  if (fileInputRef.current) fileInputRef.current.value = "";
                }}
                className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shrink-0 cursor-pointer"
              >
                Try Another Photo
              </button>
            </div>
          </section>
        )}

        {/* ============================================================ */}
        {/* 1. SNAP-TO-ALERT & MULTILINGUAL VOICE SOS INTAKE FORM         */}
        {/* ============================================================ */}
        {showIntakeForm && (
          <form
            onSubmit={handleSubmitReport}
            className="bg-white rounded-3xl border border-slate-200/90 shadow-sm overflow-hidden"
          >
            {/* Calm Reassuring Banner */}
            <div className="px-5 py-4 bg-gradient-to-r from-sky-600 to-blue-700 text-white">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-extrabold tracking-tight">
                    Snap Street Water or Record Voice SOS
                  </h2>
                  <p className="text-xs text-sky-100 mt-0.5">
                    Get instant passability guidance, shareable alerts & safe local help.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/15 border border-white/25 text-[10px] font-bold shrink-0">
                  <ShieldCheck className="w-3 h-3" />
                  ~75m Privacy
                </span>
              </div>
            </div>

            <div className="p-5 space-y-5">
              {/* Step 1: Street Flood Photo Picker */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-800 flex items-center justify-between">
                  <span>1. Street or House-Front Photo</span>
                  <span className="text-[11px] font-medium text-slate-500">
                    Include a kerb, tyre, or step if safe
                  </span>
                </label>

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
                    className="flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-sky-300 bg-sky-50/50 hover:bg-sky-50 px-4 py-8 text-center transition cursor-pointer"
                  >
                    <div className="w-12 h-12 rounded-2xl bg-sky-600 text-white flex items-center justify-center shadow-sm">
                      {resizingImage ? (
                        <Loader2 className="w-6 h-6 animate-spin" />
                      ) : (
                        <Camera className="w-6 h-6" />
                      )}
                    </div>
                    <div>
                      <p className="text-sm font-bold text-slate-900">
                        {resizingImage
                          ? "Preparing fast upload..."
                          : "Take or Choose Flood Photo"}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Stay on dry or elevated ground while taking a photo
                      </p>
                    </div>
                  </label>
                ) : (
                  <div className="relative rounded-2xl overflow-hidden border border-slate-200 bg-slate-900">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={imageDataUrl}
                      alt="Selected flood photo preview"
                      className="w-full max-h-60 object-cover"
                    />
                    <div className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-950/75 text-white text-[11px] font-semibold backdrop-blur-xs">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                      Photo Ready
                    </div>
                    <div className="absolute bottom-2.5 right-2.5 flex items-center gap-2">
                      <label
                        htmlFor="floodly-photo-input"
                        className="px-3 py-1.5 rounded-xl bg-white/95 hover:bg-white text-slate-900 text-xs font-bold shadow-sm cursor-pointer"
                      >
                        Change
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setImageDataUrl(null);
                          if (fileInputRef.current) fileInputRef.current.value = "";
                        }}
                        className="p-1.5 rounded-xl bg-slate-950/80 hover:bg-red-600 text-white shadow-sm transition cursor-pointer"
                        aria-label="Remove photo"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Step 2: Location & Street Name */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="street-name-input"
                    className="text-xs font-bold text-slate-800"
                  >
                    2. Street Location
                  </label>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleDetectGps}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold transition cursor-pointer"
                    >
                      {gpsStatus === "locating" ? (
                        <Loader2 className="w-3 h-3 animate-spin text-blue-600" />
                      ) : (
                        <LocateFixed className="w-3 h-3 text-blue-600" />
                      )}
                      <span>Use GPS</span>
                    </button>
                    <button
                      type="button"
                      onClick={scrollToMapPicker}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 text-[11px] font-semibold transition cursor-pointer"
                    >
                      <MapPin className="w-3 h-3" />
                      <span>Pin on Map</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div className="sm:col-span-2">
                    <input
                      id="street-name-input"
                      type="text"
                      value={streetName}
                      onChange={(e) => setStreetName(e.target.value)}
                      placeholder="Street or landmark name"
                      className="w-full text-sm px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 bg-slate-50/70"
                    />
                  </div>
                  <div>
                    <input
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="City (auto)"
                      className="w-full text-sm px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 bg-slate-50/70"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-500 px-1">
                  <span className="inline-flex items-center gap-1">
                    <Navigation className="w-3 h-3 text-sky-600" />
                    {gpsStatus === "locked"
                      ? `GPS locked (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})`
                      : gpsStatus === "pinned"
                      ? `Map pin set (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})`
                      : `Sector coords (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})`}
                  </span>
                  <span className="text-emerald-700 font-medium">
                    Public map fuzzed ~75m
                  </span>
                </div>
              </div>

              {/* Step 3: Multilingual Voice SOS + Optional Note */}
              <div className="space-y-2.5">
                <label className="text-xs font-bold text-slate-800 block">
                  3. Multilingual Voice SOS or Short Note{" "}
                  <span className="font-normal text-slate-500">(Optional)</span>
                </label>

                <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900">
                        Speak in Any Language
                      </p>
                      <p className="text-[11px] text-slate-500 leading-snug">
                        Stranded visitor or panicked? Speak naturally — we translate & reply in your language.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={
                        isRecording ? stopVoiceSosRecording : startVoiceSosRecording
                      }
                      className={`px-3.5 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 shrink-0 transition cursor-pointer shadow-xs ${
                        isRecording
                          ? "bg-red-600 hover:bg-red-700 text-white animate-pulse"
                          : "bg-slate-900 hover:bg-slate-800 text-white"
                      }`}
                    >
                      {isRecording ? (
                        <>
                          <Square className="w-3.5 h-3.5" />
                          <span>Stop ({formatSeconds(recordSeconds)})</span>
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
                    <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                      {micError}
                    </p>
                  )}

                  {audioDataUrl && !isRecording && (
                    <div className="flex items-center justify-between gap-2 bg-white border border-emerald-200 rounded-xl px-3 py-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                        <span className="text-xs font-semibold text-emerald-900 truncate">
                          Voice SOS attached ({formatSeconds(Math.max(1, recordSeconds))})
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <audio
                          controls
                          src={audioDataUrl}
                          className="h-7 max-w-[140px]"
                        />
                        <button
                          type="button"
                          onClick={() => setAudioDataUrl(null)}
                          className="p-1.5 text-slate-400 hover:text-red-600 transition cursor-pointer"
                          aria-label="Remove voice recording"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}

                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Optional note in any language (e.g. 'Water rising near hotel lobby, elderly person with us')"
                    className="w-full text-sm px-3 py-2 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                  />
                </div>
              </div>

              {/* Step 4: Pre-Upload "I Need Help" Category Chips */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800">
                    4. Need Local Help?{" "}
                    <span className="font-normal text-slate-500">(Optional)</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !preAidNeeded;
                      setPreAidNeeded(next);
                      if (!next) setPreAidCategories([]);
                    }}
                    className={`px-3 py-1 rounded-full text-[11px] font-bold border transition cursor-pointer ${
                      preAidNeeded || preAidCategories.length > 0
                        ? "bg-rose-600 text-white border-rose-600"
                        : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    {preAidNeeded || preAidCategories.length > 0
                      ? "I Need Help: ON"
                      : "I Need Help"}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {AID_CATEGORY_OPTIONS.map((opt) => {
                    const selected = preAidCategories.includes(opt.id);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => togglePreAidCategory(opt.id)}
                        className={`px-3 py-2 rounded-xl border text-left transition cursor-pointer ${
                          selected
                            ? "bg-rose-50 border-rose-400 text-rose-900 ring-1 ring-rose-300"
                            : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        <div className="text-xs font-bold flex items-center justify-between">
                          <span>{opt.label}</span>
                          {selected && <Check className="w-3.5 h-3.5 text-rose-600" />}
                        </div>
                        <div className="text-[10px] text-slate-500 mt-0.5">
                          {opt.shortDesc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {submitError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 font-medium">
                  {submitError}
                </div>
              )}

              {/* Primary Submit Button */}
              <button
                type="submit"
                disabled={submitting || resizingImage || !imageDataUrl}
                className="w-full py-3.5 px-5 rounded-2xl bg-blue-600 hover:bg-blue-700 disabled:opacity-55 text-white text-sm font-extrabold shadow-md shadow-blue-600/20 inline-flex items-center justify-center gap-2 transition cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Checking Street Depth & Safety...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    <span>Verify Street & Publish Alert</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}

        {/* ============================================================ */}
        {/* 2. POST-UPLOAD SAFETY & VERIFIED STREET ASSESSMENT CARDS      */}
        {/* ============================================================ */}
        {activeReport && !showIntakeForm && (
          <div className="space-y-4">
            {/* 2A. HIGH-CONTRAST REPORTER LIFE-SAFETY WARNING BANNER */}
            {showLifeSafetyBanner && (
              <section
                role="alert"
                className="rounded-3xl bg-red-600 text-white p-5 shadow-lg shadow-red-600/25 border-2 border-red-400 space-y-2"
              >
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
                    <AlertTriangle className="w-6 h-6 text-white" />
                  </div>
                  <div className="space-y-1">
                    <div className="text-[11px] font-black uppercase tracking-wider text-red-100">
                      Immediate Life-Safety Warning
                    </div>
                    <h2 className="text-base font-extrabold leading-snug">
                      Move to Higher Ground Right Now
                    </h2>
                    <p className="text-xs text-red-50 leading-relaxed font-medium">
                      {activeReport.safetyDecision.reporterDangerWarning ||
                        activeReport.safetyDecision.reason}
                    </p>
                  </div>
                </div>
              </section>
            )}

            {/* 2B. LOW-CONFIDENCE 1-TAP DEPTH CHECK */}
            {activeReport.visionAssessment.needsUserAnchorTap && (
              <section className="rounded-3xl bg-amber-50 border-2 border-amber-300 p-4 space-y-3 shadow-xs">
                <div className="flex items-start gap-2.5">
                  <Ruler className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-sm font-extrabold text-amber-950">
                      Quick 1-Tap Depth Confirmation
                    </h3>
                    <p className="text-xs text-amber-900/90 mt-0.5">
                      Visibility was tricky in this photo. Tap the closest water level to sharpen street passability for neighbours:
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {ANCHOR_TAP_OPTIONS.map((opt) => {
                    const isLoading = tappingAnchor === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={tappingAnchor !== null}
                        onClick={() => void handleAnchorTap(opt.id)}
                        className="py-3 px-3.5 rounded-2xl bg-white hover:bg-amber-100/70 border border-amber-300 text-left shadow-xs transition cursor-pointer disabled:opacity-60"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-extrabold text-slate-900">
                            {opt.title}
                          </span>
                          {isLoading && (
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-700" />
                          )}
                        </div>
                        <div className="text-[11px] font-semibold text-amber-800 mt-0.5">
                          {opt.sub}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {/* 2C. SPOKEN NATIVE GUIDANCE PLAYBACK (MULTILINGUAL VOICE SOS) */}
            {activeReport.voiceSos && (
              <section className="rounded-3xl bg-indigo-950 text-white p-5 shadow-md space-y-3.5 border border-indigo-800">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-xl bg-indigo-500/25 border border-indigo-400/40 flex items-center justify-center">
                      <Volume2 className="w-4 h-4 text-indigo-200" />
                    </div>
                    <div>
                      <h3 className="text-sm font-extrabold leading-none">
                        Multilingual Voice SOS Guidance
                      </h3>
                      <p className="text-[11px] text-indigo-200 mt-0.5">
                        Detected: {activeReport.voiceSos.detectedLanguage}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase ${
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

                {/* Native Spoken Guidance + 1-Tap Audio Playback */}
                <div className="rounded-2xl bg-white/10 border border-white/15 p-3.5 space-y-3">
                  <p className="text-sm font-semibold leading-relaxed text-white">
                    {activeReport.voiceSos.spokenGuidanceNative}
                  </p>

                  {activeReport.voiceSos.ttsAudioDataUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        if (isPlayingGuidance) {
                          stopGuidanceAudio();
                        } else if (activeReport.voiceSos?.ttsAudioDataUrl) {
                          playGuidanceAudio(activeReport.voiceSos.ttsAudioDataUrl);
                        }
                      }}
                      className="w-full py-2.5 px-4 rounded-xl bg-white text-indigo-950 hover:bg-indigo-50 text-xs font-extrabold inline-flex items-center justify-center gap-2 transition cursor-pointer shadow-xs"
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
                            Play Spoken Guidance ({activeReport.voiceSos.detectedLanguage})
                          </span>
                        </>
                      )}
                    </button>
                  )}
                </div>

                {/* Transcript & Translations */}
                <div className="space-y-2 text-xs">
                  <div className="rounded-xl bg-indigo-900/60 px-3 py-2 border border-indigo-800/80">
                    <span className="text-[10px] font-bold uppercase tracking-wide text-indigo-300 block">
                      What You Said ({activeReport.voiceSos.detectedLanguage})
                    </span>
                    <p className="text-indigo-50 mt-0.5">
                      {activeReport.voiceSos.originalTranscript}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div className="rounded-xl bg-indigo-900/40 px-3 py-2 border border-indigo-800/70">
                      <span className="text-[10px] font-bold uppercase tracking-wide text-indigo-300 block">
                        English Translation
                      </span>
                      <p className="text-indigo-50 mt-0.5">
                        {activeReport.voiceSos.englishTranslation}
                      </p>
                    </div>
                    {activeReport.voiceSos.localTranslation &&
                      activeReport.voiceSos.localTranslation.trim().toLowerCase() !==
                        activeReport.voiceSos.englishTranslation
                          .trim()
                          .toLowerCase() && (
                        <div className="rounded-xl bg-indigo-900/40 px-3 py-2 border border-indigo-800/70">
                          <span className="text-[10px] font-bold uppercase tracking-wide text-indigo-300 block">
                            Local ({activeReport.voiceSos.localLanguageName})
                          </span>
                          <p className="text-indigo-50 mt-0.5">
                            {activeReport.voiceSos.localTranslation}
                          </p>
                        </div>
                      )}
                  </div>
                </div>
              </section>
            )}

            {/* 2D. SEA STREET PASSABILITY CARD ("VERIFIED STREET ASSESSMENT") */}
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
                <section className="rounded-3xl bg-white border border-slate-200 shadow-sm overflow-hidden">
                  {/* Photo Header with Street + Depth Overlay */}
                  <div className="relative h-48 bg-slate-900 overflow-hidden">
                    {activeReport.imageDataUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={activeReport.imageDataUrl}
                        alt={activeReport.publicLocation.streetName}
                        className="w-full h-full object-cover"
                      />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/30 to-transparent" />

                    <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-950/75 text-emerald-300 text-[11px] font-bold backdrop-blur-xs border border-emerald-400/30">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Verified Street Assessment
                      </span>
                      <span
                        className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold border shadow-xs ${trend.className}`}
                      >
                        {trend.label}
                      </span>
                    </div>

                    <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between gap-3">
                      <div className="min-w-0 text-white">
                        <div className="text-[11px] text-sky-200 font-semibold flex items-center gap-1">
                          <MapPin className="w-3 h-3 shrink-0" />
                          <span className="truncate">
                            {activeReport.publicLocation.city} · Privacy-Fuzzed ~75m
                          </span>
                        </div>
                        <h2 className="text-lg font-extrabold leading-tight truncate mt-0.5">
                          {activeReport.publicLocation.streetName}
                        </h2>
                        {activeReport.corridorReportCount > 1 && (
                          <p className="text-[11px] text-slate-200 mt-0.5">
                            {activeReport.corridorReportCount} verified reports along this corridor
                          </p>
                        )}
                      </div>

                      <div className="shrink-0 text-right bg-white/95 text-slate-950 rounded-2xl px-3.5 py-2 shadow-md">
                        <div className="text-xl font-black leading-none">
                          {activeReport.visionAssessment.minDepthCm}–
                          {activeReport.visionAssessment.maxDepthCm}
                          <span className="text-xs font-bold text-blue-700 ml-0.5">
                            cm
                          </span>
                        </div>
                        <div className="text-[10px] font-bold text-slate-600 mt-0.5">
                          {activeReport.visionAssessment.severityLabel}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Passability Body */}
                  <div className="p-5 space-y-4">
                    {/* 4 SEA Passability Pills */}
                    <div className="grid grid-cols-2 gap-2.5">
                      <div
                        className={`rounded-2xl border px-3 py-2.5 flex items-center gap-2.5 ${walk.classes}`}
                      >
                        <Footprints className="w-4 h-4 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-[10px] font-bold uppercase opacity-75">
                            Walk
                          </div>
                          <div className="text-xs font-extrabold truncate">
                            {walk.label}
                          </div>
                        </div>
                      </div>

                      <div
                        className={`rounded-2xl border px-3 py-2.5 flex items-center gap-2.5 ${bike.classes}`}
                      >
                        <Bike className="w-4 h-4 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-[10px] font-bold uppercase opacity-75">
                            Motorbike / Scooter
                          </div>
                          <div className="text-xs font-extrabold truncate">
                            {bike.label}
                          </div>
                        </div>
                      </div>

                      <div
                        className={`rounded-2xl border px-3 py-2.5 flex items-center gap-2.5 ${car.classes}`}
                      >
                        <Car className="w-4 h-4 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-[10px] font-bold uppercase opacity-75">
                            Car / Sedan
                          </div>
                          <div className="text-xs font-extrabold truncate">
                            {car.label}
                          </div>
                        </div>
                      </div>

                      <div
                        className={`rounded-2xl border px-3 py-2.5 flex items-center gap-2.5 ${
                          activeReport.visionAssessment.passability.boatOnly
                            ? "bg-red-600 text-white border-red-600"
                            : "bg-slate-50 text-slate-700 border-slate-200"
                        }`}
                      >
                        <Ship className="w-4 h-4 shrink-0" />
                        <div className="min-w-0">
                          <div
                            className={`text-[10px] font-bold uppercase ${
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
                      <div className="space-y-1.5">
                        <h4 className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                          Visual Scale Reference
                        </h4>
                        <div className="flex flex-wrap gap-1.5">
                          {activeReport.visionAssessment.anchorsDetected.map(
                            (anchor, idx) => (
                              <span
                                key={`${anchor}-${idx}`}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-700"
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
                      <div className="rounded-2xl bg-amber-50/80 border border-amber-200 p-3.5 space-y-1.5">
                        <h4 className="text-[11px] font-extrabold uppercase tracking-wide text-amber-900 flex items-center gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                          Street Hazards Detected
                        </h4>
                        <ul className="space-y-1">
                          {activeReport.visionAssessment.hazards.map((h, i) => (
                            <li
                              key={`${h}-${i}`}
                              className="text-xs text-amber-950 font-medium flex items-start gap-1.5"
                            >
                              <span className="text-amber-600 font-bold">•</span>
                              <span>{h}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Resident Safety Guidance */}
                    {activeReport.visionAssessment.residentSafetyBullets.length >
                      0 && (
                      <div className="space-y-1.5">
                        <h4 className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                          Recommended Next Steps
                        </h4>
                        <ul className="space-y-1.5">
                          {activeReport.visionAssessment.residentSafetyBullets.map(
                            (bullet, idx) => (
                              <li
                                key={`${bullet}-${idx}`}
                                className="text-xs text-slate-700 leading-relaxed flex items-start gap-2"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                                <span>{bullet}</span>
                              </li>
                            )
                          )}
                        </ul>
                      </div>
                    )}

                    {/* Privacy Actions Note */}
                    {activeReport.safetyDecision.privacyActions.length > 0 && (
                      <div className="text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2 flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>
                          Safety Shield:{" "}
                          {activeReport.safetyDecision.privacyActions.join(" · ")}
                        </span>
                      </div>
                    )}

                    {/* 1-Tap Shareable Social Flood Card CTA */}
                    <button
                      type="button"
                      onClick={() => setShowShareModal(true)}
                      className="w-full py-3 px-4 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 transition cursor-pointer shadow-xs"
                    >
                      <Share2 className="w-4 h-4 text-sky-300" />
                      <span>Share WhatsApp / Instagram Flood Card</span>
                    </button>
                  </div>
                </section>
              );
            })()}

            {/* 2E. 1-TAP NEED HELP TOGGLE & CATEGORY UPDATER */}
            {(() => {
              const aidBadge = getAidStatusBadge(activeReport);
              return (
                <section className="rounded-3xl bg-white border border-slate-200 shadow-sm p-5 space-y-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      <div className="w-9 h-9 rounded-2xl bg-rose-50 text-rose-600 border border-rose-200 flex items-center justify-center shrink-0">
                        <HeartHandshake className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="text-sm font-extrabold text-slate-900">
                          Community Neighbour Help
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Request free, protected support from verified nearby neighbours.
                        </p>
                      </div>
                    </div>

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
                      className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold border transition shrink-0 cursor-pointer disabled:opacity-60 ${
                        activeReport.aidRequest.needed
                          ? "bg-rose-600 text-white border-rose-600"
                          : "bg-slate-100 text-slate-800 border-slate-200 hover:bg-slate-200"
                      }`}
                    >
                      {updatingAid
                        ? "Updating..."
                        : activeReport.aidRequest.needed
                        ? "Help Active"
                        : "I Need Help"}
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${aidBadge.classes}`}
                    >
                      {aidBadge.label}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      1-tap to update needs
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {AID_CATEGORY_OPTIONS.map((opt) => {
                      const active = activeReport.aidRequest.categories.includes(
                        opt.id
                      );
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={updatingAid}
                          onClick={() => handleTogglePostAidCategory(opt.id)}
                          className={`px-3 py-2.5 rounded-xl border text-left transition cursor-pointer disabled:opacity-60 ${
                            active
                              ? "bg-rose-50 border-rose-400 text-rose-950 ring-1 ring-rose-300"
                              : "bg-slate-50/70 border-slate-200 text-slate-700 hover:bg-slate-100"
                          }`}
                        >
                          <div className="text-xs font-bold flex items-center justify-between">
                            <span>{opt.label}</span>
                            {active && <Check className="w-3.5 h-3.5 text-rose-600" />}
                          </div>
                          <div className="text-[10px] text-slate-500 mt-0.5">
                            {opt.shortDesc}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {activeReport.aidRequest.needed && myThreads.length === 0 && (
                    <div className="rounded-2xl bg-sky-50 border border-sky-200 p-3 flex items-center gap-2.5 text-xs text-sky-900">
                      <MessageCircle className="w-4 h-4 text-sky-600 shrink-0" />
                      <span>
                        Your request is visible to nearby neighbours. A protected, auto-translated chat will appear here as soon as someone joins.
                      </span>
                    </div>
                  )}
                </section>
              );
            })()}

            {/* 2F. 1-TAP REGIONAL CIVIC HOTLINE BRIEF */}
            <section className="rounded-3xl bg-white border border-slate-200 shadow-sm p-5 space-y-3.5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-blue-700">
                    Regional Emergency & Civic Brief
                  </span>
                  <h3 className="text-sm font-extrabold text-slate-900 mt-0.5">
                    {activeReport.regionalBrief.agencyName}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {activeReport.regionalBrief.civicChannelLabel}
                  </p>
                </div>

                <a
                  href={`tel:${extractPrimaryDialNumber(
                    activeReport.regionalBrief.emergencyNumber
                  )}`}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold shadow-xs shrink-0 transition"
                >
                  <PhoneCall className="w-3.5 h-3.5" />
                  <span>{activeReport.regionalBrief.emergencyNumber}</span>
                </a>
              </div>

              <pre className="text-[11px] font-mono leading-relaxed text-slate-700 bg-slate-50 border border-slate-200 rounded-2xl p-3.5 whitespace-pre-wrap break-words">
                {activeReport.regionalBrief.formattedBriefText}
              </pre>

              <div className="grid grid-cols-2 gap-2.5">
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
                      <span className="text-emerald-700">Brief Copied!</span>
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
            </section>
          </div>
        )}

        {/* ============================================================ */}
        {/* 3. OPEN NEIGHBOUR PROTECTED CHAT (LIVE WHENEVER MATCHED)      */}
        {/* ============================================================ */}
        {session && activeThread && (
          <section className="space-y-2.5">
            <div className="flex items-center justify-between px-1">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                <h2 className="text-sm font-extrabold text-slate-900">
                  Live Neighbour Help Chat
                </h2>
              </div>

              {myThreads.length > 1 && (
                <div className="flex items-center gap-1.5">
                  {myThreads.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSelectedThreadId(t.id)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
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
            </div>

            <ProtectedAidChat
              thread={activeThread}
              messages={messages}
              session={session}
            />
          </section>
        )}

        {/* ============================================================ */}
        {/* 4. LIVE NEIGHBOURHOOD STREET MAP                              */}
        {/* ============================================================ */}
        <section
          ref={mapSectionRef}
          className="rounded-3xl bg-white border border-slate-200 shadow-sm p-4 space-y-3"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-blue-600" />
                <span>Live Neighbourhood Street Map</span>
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {reports.length === 0
                  ? "No active street reports yet — snap a photo above to alert neighbours."
                  : `${reports.length} active street ${
                      reports.length === 1 ? "report" : "reports"
                    } · Public pins fuzzed ~75m for privacy`}
              </p>
            </div>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[10px] font-bold text-emerald-800 shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              Live
            </span>
          </div>

          {pickingOnMap && (
            <div className="px-3.5 py-2.5 rounded-xl bg-blue-600 text-white text-xs font-bold flex items-center justify-between gap-2">
              <span>Tap anywhere on the map to pin your street report location</span>
              <button
                type="button"
                onClick={() => setPickingOnMap(false)}
                className="text-[11px] underline text-blue-100 hover:text-white cursor-pointer"
              >
                Done
              </button>
            </div>
          )}

          <FloodGoogleMap
            reports={reports}
            usePreciseCoordinates={false}
            userCenter={coords}
            onPickLocation={handlePickLocation}
            selectedReportId={selectedMapReportId}
            onSelectReport={(r) => setSelectedMapReportId(r.id)}
            heightClassName="h-[340px]"
          />

          <p className="text-[11px] text-slate-500 text-center">
            Tap any flood badge for passability details, or tap the map to adjust your report pin.
          </p>

          {/* Compact Nearby Street Strip */}
          {reports.length > 0 && (
            <div className="pt-1 space-y-2">
              <h3 className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                Recent Street Conditions Nearby
              </h3>
              <div className="flex gap-2.5 overflow-x-auto pb-1">
                {reports.slice(0, 6).map((rpt) => {
                  const tr = getTrendBadge(rpt.corridorTrend);
                  const isMine = session && rpt.reporterId === session.userId;
                  return (
                    <button
                      key={rpt.id}
                      type="button"
                      onClick={() => {
                        setSelectedMapReportId(rpt.id);
                        if (isMine) {
                          setActiveReportId(rpt.id);
                          setShowIntakeForm(false);
                        }
                      }}
                      className={`min-w-[205px] max-w-[220px] shrink-0 text-left p-3 rounded-2xl border transition cursor-pointer ${
                        selectedMapReportId === rpt.id
                          ? "bg-sky-50/70 border-sky-400 shadow-xs"
                          : "bg-slate-50 border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-xs font-extrabold text-slate-900 truncate">
                          {rpt.publicLocation.streetName}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full border shrink-0 ${tr.className}`}
                        >
                          {tr.label}
                        </span>
                      </div>
                      <div className="mt-1.5 flex items-baseline justify-between">
                        <span className="text-sm font-black text-slate-900">
                          {rpt.visionAssessment.minDepthCm}–
                          {rpt.visionAssessment.maxDepthCm} cm
                        </span>
                        <span className="text-[10px] font-semibold text-slate-500">
                          {rpt.visionAssessment.severityLabel}
                        </span>
                      </div>
                      <div className="mt-1.5 text-[10px] text-slate-600 truncate">
                        Bike: <strong>{rpt.visionAssessment.passability.motorbike}</strong> · Car:{" "}
                        <strong>{rpt.visionAssessment.passability.sedan}</strong>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      </main>

      {/* Shareable Social Flood Card Modal */}
      {showShareModal && activeReport && (
        <SocialFloodCardModal
          report={activeReport}
          onClose={() => setShowShareModal(false)}
        />
      )}
    </div>
  );
}
