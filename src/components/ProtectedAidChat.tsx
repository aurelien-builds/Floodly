"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  ShieldCheck,
  ShieldAlert,
  Send,
  Mic,
  Square,
  Volume2,
  Loader2,
  Globe,
} from "lucide-react";
import type {
  AidThread,
  ChatDecisionVerdict,
  ChatMessage,
  TabUserSession,
} from "@/lib/types";
import { syncMutationToFirestoreAndTabs } from "@/lib/realtime-client";

interface ProtectedAidChatProps {
  thread: AidThread;
  messages: ChatMessage[];
  session: TabUserSession;
  onClose?: () => void;
}

export function ProtectedAidChat({
  thread,
  messages,
  session,
  onClose,
}: ProtectedAidChatProps) {
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [recording, setRecording] = useState(false);
  const [blockedAlert, setBlockedAlert] = useState<ChatDecisionVerdict | null>(
    null
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [autoSpeakReplies, setAutoSpeakReplies] = useState(true);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const effectiveRole =
    thread.residentId === session.userId ? "RESIDENT" : "NEIGHBOR";

  const threadMessages = useMemo(
    () =>
      messages
        .filter((m) => m.threadId === thread.id)
        .sort(
          (a, b) =>
            new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
        ),
    [messages, thread.id]
  );

  async function submitMessage(payload: {
    text?: string;
    audioDataUrl?: string | null;
  }) {
    setSending(true);
    setBlockedAlert(null);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "message",
          threadId: thread.id,
          senderId: session.userId,
          senderName: session.displayName,
          senderRole: effectiveRole,
          senderLang: session.preferredLanguage,
          text: payload.text,
          audioDataUrl: payload.audioDataUrl ?? null,
          generateTts: autoSpeakReplies || Boolean(payload.audioDataUrl),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Could not send message.");
        return;
      }

      if (data.blocked) {
        setBlockedAlert(data.decisionCheck as ChatDecisionVerdict);
        await syncMutationToFirestoreAndTabs({ trace: data.trace });
        return;
      }

      setDraft("");
      await syncMutationToFirestoreAndTabs({
        message: data.message,
        trace: data.trace,
      });
    } catch {
      setErrorMsg("Network error sending message.");
    } finally {
      setSending(false);
    }
  }

  async function startVoiceRecording() {
    setErrorMsg(null);
    setBlockedAlert(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      chunksRef.current = [];
      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      mr.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, {
          type: mr.mimeType || "audio/webm",
        });
        const reader = new FileReader();
        reader.onloadend = () => {
          const dataUrl = reader.result as string;
          void submitMessage({ audioDataUrl: dataUrl });
        };
        reader.readAsDataURL(blob);
      };
      mediaRecorderRef.current = mr;
      mr.start();
      setRecording(true);
    } catch {
      setErrorMsg("Microphone permission denied or unavailable.");
    }
  }

  function stopVoiceRecording() {
    if (mediaRecorderRef.current && recording) {
      mediaRecorderRef.current.stop();
      setRecording(false);
    }
  }

  function playAudio(url: string) {
    try {
      const audio = new Audio(url);
      void audio.play();
    } catch {
      // ignore playback error
    }
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
      {/* Header */}
      <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="text-xs font-bold tracking-wide uppercase text-emerald-300">
              Protected Neighbour Bridge
            </span>
          </div>
          <p className="text-sm font-semibold truncate mt-0.5">
            {effectiveRole === "RESIDENT"
              ? `Connected with ${thread.helperName}`
              : `Helping ${thread.residentName}`}{" "}
            · {thread.streetSummary}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setAutoSpeakReplies((v) => !v)}
            className={`text-[11px] px-2.5 py-1 rounded-full border transition ${
              autoSpeakReplies
                ? "bg-emerald-500/20 border-emerald-400/50 text-emerald-200"
                : "bg-slate-800 border-slate-700 text-slate-400"
            }`}
            title="Synthesize translated voice audio"
          >
            TTS {autoSpeakReplies ? "On" : "Off"}
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="text-xs text-slate-300 hover:text-white px-2 py-1"
            >
              Close
            </button>
          )}
        </div>
      </div>

      {/* Sub-banner */}
      <div className="px-4 py-2 bg-emerald-50 border-b border-emerald-100 flex items-center justify-between text-[11px] text-emerald-900">
        <span className="flex items-center gap-1.5">
          <Globe className="w-3.5 h-3.5 text-emerald-700" />
          Auto-translating between <strong>{thread.residentLang}</strong> &{" "}
          <strong>{thread.helperLang}</strong>
        </span>
        <span className="font-medium">No fees · Scam & PII Guard Active</span>
      </div>

      {/* Messages */}
      <div className="p-4 space-y-3 max-h-[300px] min-h-[180px] overflow-y-auto bg-slate-50/60">
        {threadMessages.length === 0 ? (
          <p className="text-xs text-slate-500 text-center py-8">
            Coordinate safe high-ground handoff, dry supplies, or translation here.
            Messages and voice notes translate automatically.
          </p>
        ) : (
          threadMessages.map((msg) => {
            const isMine = msg.senderId === session.userId;
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  isMine ? "items-end" : "items-start"
                }`}
              >
                <span className="text-[10px] text-slate-500 mb-0.5 px-1">
                  {msg.senderName} ({msg.originalLang})
                </span>
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm shadow-xs ${
                    isMine
                      ? "bg-blue-600 text-white rounded-br-sm"
                      : "bg-white border border-slate-200 text-slate-900 rounded-bl-sm"
                  }`}
                >
                  <p className="font-medium leading-snug">
                    {isMine ? msg.originalText : msg.translatedText}
                  </p>
                  {msg.originalText.trim().toLowerCase() !==
                    msg.translatedText.trim().toLowerCase() && (
                    <p
                      className={`text-xs mt-1 pt-1 border-t ${
                        isMine
                          ? "border-blue-400/40 text-blue-100"
                          : "border-slate-100 text-slate-500"
                      }`}
                    >
                      {isMine
                        ? `Translated (${msg.targetLang}): ${msg.translatedText}`
                        : `Original (${msg.originalLang}): ${msg.originalText}`}
                    </p>
                  )}
                  {msg.ttsAudioDataUrl && (
                    <button
                      type="button"
                      onClick={() => playAudio(msg.ttsAudioDataUrl!)}
                      className={`mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                        isMine
                          ? "bg-blue-700 text-white"
                          : "bg-slate-100 text-slate-800 hover:bg-slate-200"
                      }`}
                    >
                      <Volume2 className="w-3 h-3" /> Play Translated Audio
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Safety Guard Blocked Banner */}
      {blockedAlert && (
        <div className="mx-3 mb-2 p-3 rounded-xl bg-red-50 border border-red-200 text-red-900 flex items-start gap-2.5">
          <ShieldAlert className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <div className="text-xs space-y-0.5">
            <p className="font-bold text-red-800">
              Message Blocked by Safety Guard ({blockedAlert.action})
            </p>
            <p>{blockedAlert.reason}</p>
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="mx-3 mb-2 px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
          {errorMsg}
        </div>
      )}

      {/* Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!draft.trim() || sending) return;
          void submitMessage({ text: draft.trim() });
        }}
        className="p-3 bg-white border-t border-slate-200 flex items-center gap-2"
      >
        <button
          type="button"
          disabled={sending}
          onClick={recording ? stopVoiceRecording : startVoiceRecording}
          className={`p-2.5 rounded-xl border transition shrink-0 ${
            recording
              ? "bg-red-600 border-red-600 text-white animate-pulse"
              : "bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200"
          }`}
          title={recording ? "Stop & send translated voice" : "Speak in any language"}
        >
          {recording ? <Square className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
        </button>

        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={
            recording
              ? "Recording voice... tap stop to translate & send"
              : `Type in ${session.preferredLanguage}...`
          }
          disabled={sending || recording}
          className="flex-1 text-sm px-3.5 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
        />

        <button
          type="submit"
          disabled={sending || recording || !draft.trim()}
          className="px-3.5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-1.5 shrink-0"
        >
          {sending ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Send className="w-4 h-4" />
          )}
        </button>
      </form>
    </div>
  );
}
