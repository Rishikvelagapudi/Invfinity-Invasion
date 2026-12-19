import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Loader2,
  Maximize2,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import { AgentState, StoredEvidenceCase } from '../types';
import {
  clearIncidentMemory,
  createInitialAgents,
  deleteIncidentCase,
  getSavedRecipientEmail,
  loadIncidentMemory,
  runMultiAgentPipeline,
  saveRecipientEmail,
} from '../services/agentPipeline';
import { AgentPipelinePanel } from './AgentPipelinePanel';

interface CameraSlotState {
  id: 'C1' | 'C2' | 'C3' | 'C4';
  name: string;
  file: File | null;
  videoUrl: string | null;
  isAnalyzing: boolean;
  statusText: string;
  error: string | null;
  agents: AgentState[];
  evidenceCase: StoredEvidenceCase | null;
}

interface CameraFeedsWorkspaceProps {
  onOpenWorkbench: (caseId: string) => void;
}

const DEFAULT_CAMERAS: { id: 'C1' | 'C2' | 'C3' | 'C4'; name: string }[] = [
  { id: 'C1', name: 'C1' },
  { id: 'C2', name: 'C2' },
  { id: 'C3', name: 'C3' },
  { id: 'C4', name: 'C4' },
];

const createInitialSlots = (): CameraSlotState[] =>
  DEFAULT_CAMERAS.map((cam) => ({
    id: cam.id,
    name: cam.name,
    file: null,
    videoUrl: null,
    isAnalyzing: false,
    statusText: 'Blank panel — upload video to start 7 agents',
    error: null,
    agents: createInitialAgents(),
    evidenceCase: null,
  }));

const getSlotVisualStatus = (slot: CameraSlotState) => {
  if (slot.isAnalyzing) {
    return {
      badge: 'SCANNING',
      dot: 'bg-lime-300 animate-pulse',
      pill: 'bg-emerald-500/80 text-black',
      border: 'border-lime-300/60 shadow-[0_0_25px_rgba(200,240,60,0.2)]',
      overlayBg: 'bg-emerald-950/90 border-emerald-400/40 text-lime-200',
    };
  }
  if (slot.error) {
    return {
      badge: 'ERROR',
      dot: 'bg-red-500',
      pill: 'bg-red-600/90 text-white',
      border: 'border-red-500/60',
      overlayBg: 'bg-red-950/90 border-red-400/40 text-red-200',
    };
  }
  if (slot.evidenceCase) {
    const risk = slot.evidenceCase.report.scores.riskLevel;
    const pLevel = slot.evidenceCase.priority.level;
    if (risk === 'HIGH' || pLevel.startsWith('P1')) {
      return {
        badge: 'RED',
        dot: 'bg-red-500 animate-pulse',
        pill: 'bg-red-600 text-white',
        border: 'border-red-500/70 shadow-[0_0_24px_rgba(239,68,68,0.28)]',
        overlayBg: 'bg-red-600/85 border-red-300/40 text-white',
      };
    }
    if (risk === 'MEDIUM' || pLevel.startsWith('P2') || pLevel.startsWith('P3')) {
      return {
        badge: 'YELLOW',
        dot: 'bg-amber-400 animate-pulse',
        pill: 'bg-amber-500 text-black',
        border: 'border-amber-400/70 shadow-[0_0_22px_rgba(245,158,11,0.24)]',
        overlayBg: 'bg-amber-500/90 border-amber-200/40 text-black',
      };
    }
    return {
      badge: 'GREEN',
      dot: 'bg-emerald-400',
      pill: 'bg-emerald-500 text-black',
      border: 'border-emerald-400/60 shadow-[0_0_20px_rgba(16,185,129,0.2)]',
      overlayBg: 'bg-emerald-600/85 border-emerald-200/30 text-white',
    };
  }
  if (slot.videoUrl) {
    return {
      badge: 'LIVE',
      dot: 'bg-emerald-400',
      pill: 'bg-emerald-500 text-black',
      border: 'border-emerald-400/40',
      overlayBg: 'bg-black/75 border-emerald-400/30 text-emerald-200',
    };
  }
  return {
    badge: 'EMPTY',
    dot: 'bg-white/30',
    pill: 'bg-white/10 text-white/60',
    border: 'border-emerald-400/20',
    overlayBg: 'bg-black/60 border-white/10 text-white/60',
  };
};

const getSeverityPill = (c: StoredEvidenceCase) => {
  const p = c.priority.level;
  if (p.startsWith('P1') || c.report.scores.riskLevel === 'HIGH') {
    return {
      label: 'Critical',
      pill: 'bg-red-500 text-white',
      card: 'border-red-500/70 shadow-[0_0_25px_rgba(239,68,68,0.22)] bg-gradient-to-br from-red-950/60 via-[#07150e] to-[#041009]',
    };
  }
  if (p.startsWith('P2') || c.report.scores.riskLevel === 'MEDIUM') {
    return {
      label: 'High',
      pill: 'bg-amber-500 text-black',
      card: 'border-amber-400/45 bg-[#04140c]/90 hover:border-amber-300/70',
    };
  }
  if (p.startsWith('P3')) {
    return {
      label: 'Medium',
      pill: 'bg-teal-400 text-black',
      card: 'border-emerald-400/30 bg-[#04140c]/90 hover:border-emerald-300/60',
    };
  }
  return {
    label: 'Low',
    pill: 'bg-emerald-500 text-black',
    card: 'border-emerald-400/25 bg-[#04140c]/90 hover:border-lime-300/50',
  };
};

const formatClockTime = (iso: string) => {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  } catch {
    return '';
  }
};

export function CameraFeedsWorkspace({ onOpenWorkbench }: CameraFeedsWorkspaceProps) {
  const [slots, setSlots] = useState<CameraSlotState[]>(createInitialSlots);
  const [selectedSlotId, setSelectedSlotId] = useState<'C1' | 'C2' | 'C3' | 'C4'>('C1');
  const [incidentQueue, setIncidentQueue] = useState<StoredEvidenceCase[]>(() =>
    loadIncidentMemory()
  );
  const [recipientEmail, setRecipientEmail] = useState<string>(() => getSavedRecipientEmail());
  const [dragOverSlotId, setDragOverSlotId] = useState<string | null>(null);
  const [fullscreenSlotId, setFullscreenSlotId] = useState<'C1' | 'C2' | 'C3' | 'C4' | null>(null);

  const fileInputsRef = useRef<Record<string, HTMLInputElement | null>>({});
  const topUploadInputRef = useRef<HTMLInputElement | null>(null);
  const inFlightRef = useRef<Record<string, number>>({});

  // Clean up object URLs on unmount
  const slotsRef = useRef(slots);
  slotsRef.current = slots;
  useEffect(() => {
    return () => {
      slotsRef.current.forEach((s) => {
        if (s.videoUrl) URL.revokeObjectURL(s.videoUrl);
      });
    };
  }, []);

  const updateSlot = (id: 'C1' | 'C2' | 'C3' | 'C4', patch: Partial<CameraSlotState>) => {
    setSlots((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  const assignAndAnalyzeVideo = async (slotId: 'C1' | 'C2' | 'C3' | 'C4', file: File) => {
    if (!file.type.startsWith('video/') && !/\.(mp4|webm|mov|avi|mkv|m4v)$/i.test(file.name)) {
      updateSlot(slotId, { error: 'Please upload a valid video file (MP4, WebM, MOV, AVI, MKV).' });
      return;
    }

    const slotMeta = DEFAULT_CAMERAS.find((c) => c.id === slotId)!;
    const prevSlot = slotsRef.current.find((s) => s.id === slotId);
    if (prevSlot?.videoUrl) URL.revokeObjectURL(prevSlot.videoUrl);

    const videoUrl = URL.createObjectURL(file);
    setSelectedSlotId(slotId);
    updateSlot(slotId, {
      file,
      videoUrl,
      isAnalyzing: true,
      error: null,
      evidenceCase: null,
      agents: createInitialAgents(),
      statusText: 'Agent 5 (Orchestrator): Auto-starting 7-agent pipeline...',
    });

    const runToken = Date.now() + Math.random();
    inFlightRef.current[slotId] = runToken;

    try {
      const completedCase = await runMultiAgentPipeline(
        file,
        recipientEmail,
        {
          onAgentsUpdate: (agents) => {
            if (inFlightRef.current[slotId] === runToken) updateSlot(slotId, { agents });
          },
          onStatusUpdate: (statusText) => {
            if (inFlightRef.current[slotId] === runToken) updateSlot(slotId, { statusText });
          },
        },
        slotMeta
      );

      if (inFlightRef.current[slotId] !== runToken) return;

      updateSlot(slotId, {
        isAnalyzing: false,
        evidenceCase: completedCase,
        statusText: `All 7 agents complete — ${completedCase.priority.level}`,
      });
      setIncidentQueue(loadIncidentMemory());
    } catch (err: any) {
      if (inFlightRef.current[slotId] !== runToken) return;
      updateSlot(slotId, {
        isAnalyzing: false,
        error: err?.message || 'Analysis failed.',
        statusText: `Analysis error: ${err?.message || 'Unknown error'}`,
      });
    }
  };

  const handleTopUpload = (file: File | undefined) => {
    if (!file) return;
    // Place in first empty panel, otherwise currently selected panel
    const emptySlot = slotsRef.current.find((s) => !s.videoUrl);
    const targetId = emptySlot ? emptySlot.id : selectedSlotId;
    void assignAndAnalyzeVideo(targetId, file);
  };

  const handleClearSlot = (slotId: 'C1' | 'C2' | 'C3' | 'C4') => {
    const slot = slotsRef.current.find((s) => s.id === slotId);
    if (slot?.videoUrl) URL.revokeObjectURL(slot.videoUrl);
    updateSlot(slotId, {
      file: null,
      videoUrl: null,
      isAnalyzing: false,
      error: null,
      evidenceCase: null,
      agents: createInitialAgents(),
      statusText: 'Blank panel — upload video to start 7 agents',
    });
    if (fullscreenSlotId === slotId) setFullscreenSlotId(null);
  };

  const activeSlots = slots.filter((s) => Boolean(s.videoUrl));
  const visibleSlots = activeSlots.length > 0 ? activeSlots : [slots[0]];
  const selectedSlot = visibleSlots.find((s) => s.id === selectedSlotId) || visibleSlots[0];
  const fullscreenSlot = fullscreenSlotId ? slots.find((s) => s.id === fullscreenSlotId) || null : null;

  return (
    <div className="space-y-6">
      {/* Main Control-Room Grid: Camera Feeds (left ~70%) + Incident Queue (right ~30%) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-5 items-stretch">
        {/* LEFT: Camera Feeds 2x2 Panel */}
        <section className="xl:col-span-8 rounded-2xl bg-[#03120b]/90 border border-emerald-400/25 backdrop-blur-xl p-3.5 sm:p-4 flex flex-col gap-3 shadow-[0_20px_50px_-20px_rgba(16,185,129,0.28)]">
          {/* Panel Header with Top Upload Button */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center">
                <Video className="w-4 h-4 text-emerald-300" />
              </div>
              <h2 className="text-base sm:text-lg font-black text-white tracking-tight">
                Camera Feeds
              </h2>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => topUploadInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-gradient-to-r from-teal-400 via-emerald-400 to-lime-300 text-black font-black uppercase text-[11px] tracking-wider shadow-[0_0_18px_rgba(16,185,129,0.4)] hover:scale-105 transition-all cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Cam</span>
              </button>
              <input
                ref={topUploadInputRef}
                type="file"
                accept="video/*"
                className="hidden"
                onChange={(e) => {
                  handleTopUpload(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </div>
          </div>

          {/* Dynamic Camera Grid (shows only projected video panels; 1 blank C1 panel if empty) */}
          <div
            className={`grid gap-3 sm:gap-3.5 flex-1 ${
              visibleSlots.length === 1 ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'
            }`}
          >
            {visibleSlots.map((slot) => {
              const st = getSlotVisualStatus(slot);
              const isSelected = slot.id === selectedSlotId;
              const isDrag = dragOverSlotId === slot.id;

              return (
                <div
                  key={slot.id}
                  onClick={() => setSelectedSlotId(slot.id)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverSlotId(slot.id);
                  }}
                  onDragLeave={() => setDragOverSlotId(null)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOverSlotId(null);
                    const file = e.dataTransfer.files?.[0];
                    if (file) void assignAndAnalyzeVideo(slot.id, file);
                  }}
                  className={`relative aspect-video rounded-xl overflow-hidden border transition-all group cursor-pointer ${
                    isDrag
                      ? 'border-lime-300 ring-2 ring-lime-300/60 bg-emerald-500/10'
                      : isSelected
                      ? `${st.border} ring-1 ring-emerald-300/40`
                      : st.border
                  } bg-[#020a06]`}
                >
                  {/* Video element (auto-plays if loaded!) OR clean blank panel */}
                  {slot.videoUrl ? (
                    <video
                      src={slot.videoUrl}
                      autoPlay
                      muted
                      loop
                      playsInline
                      className="w-full h-full object-cover block"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center gap-2.5 bg-[linear-gradient(rgba(16,185,129,0.04)_1px,transparent_1px),linear-gradient(90deg,rgba(16,185,129,0.04)_1px,transparent_1px)] bg-[size:22px_22px] p-4">
                      <div className="w-11 h-11 rounded-2xl bg-emerald-500/10 border border-dashed border-emerald-400/35 flex items-center justify-center text-emerald-400/70">
                        <Video className="w-5 h-5" />
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          fileInputsRef.current[slot.id]?.click();
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-emerald-500/20 border border-emerald-400/45 text-[11px] font-bold text-emerald-200 hover:bg-emerald-500 hover:text-black transition-all cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Cam</span>
                      </button>
                      <span className="text-[10px] font-mono text-white/30">
                        Blank panel • Drop video to auto-analyze
                      </span>
                    </div>
                  )}

                  {/* Top subtle dark scrim for legibility */}
                  <div className="pointer-events-none absolute inset-x-0 top-0 h-14 bg-gradient-to-b from-black/80 via-black/35 to-transparent" />
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />

                  {/* Top-Left: Dot + Camera Label */}
                  <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-black/55 backdrop-blur-sm">
                    <span className={`w-2 h-2 rounded-full ${st.dot}`} />
                    <span className="text-[11px] sm:text-xs font-bold text-white drop-shadow">
                      {slot.id}
                    </span>
                  </div>

                  {/* Top-Right: Status Badge + Upload/Replace Button */}
                  <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
                    <button
                      type="button"
                      title={`Upload video to ${slot.id}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        fileInputsRef.current[slot.id]?.click();
                      }}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-black/65 border border-emerald-400/40 text-[10px] font-bold text-emerald-200 hover:bg-emerald-500 hover:text-black transition-all cursor-pointer"
                    >
                      <Upload className="w-2.5 h-2.5" />
                      <span className="hidden sm:inline">{slot.videoUrl ? 'Replace' : 'Cam'}</span>
                    </button>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider ${st.pill}`}
                    >
                      {st.badge}
                    </span>
                  </div>

                  {/* Scanning Indicator Overlay */}
                  {slot.isAnalyzing && (
                    <div className="pointer-events-none absolute inset-0 bg-black/45 backdrop-blur-[1px] flex flex-col items-center justify-center gap-1.5 px-3 text-center">
                      <Loader2 className="w-6 h-6 text-lime-300 animate-spin" />
                      <span className="text-[11px] font-mono text-lime-200 line-clamp-2">
                        {slot.statusText}
                      </span>
                    </div>
                  )}

                  {/* Bottom-Left: Detection / Status Pill */}
                  {(slot.evidenceCase || slot.error) && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (slot.evidenceCase) onOpenWorkbench(slot.evidenceCase.id);
                      }}
                      className={`absolute bottom-2.5 left-2.5 max-w-[75%] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[10px] sm:text-[11px] font-bold truncate backdrop-blur-md cursor-pointer ${st.overlayBg}`}
                    >
                      {slot.error ? (
                        <>
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{slot.error}</span>
                        </>
                      ) : slot.evidenceCase?.report.caseType === 'Normal' ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">Normal — No Threat Detected</span>
                        </>
                      ) : (
                        <>
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">
                            {slot.evidenceCase?.report.caseType} Detected
                          </span>
                        </>
                      )}
                    </button>
                  )}

                  {/* Bottom-Right: Clear + Fullscreen */}
                  {slot.videoUrl && (
                    <div className="absolute bottom-2.5 right-2.5 flex items-center gap-1.5">
                      <button
                        type="button"
                        title={`Remove video from ${slot.id}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleClearSlot(slot.id);
                        }}
                        className="w-7 h-7 rounded-lg bg-black/65 border border-white/15 flex items-center justify-center text-white/75 hover:text-red-300 hover:border-red-400/50 transition-all cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Expand feed"
                        onClick={(e) => {
                          e.stopPropagation();
                          setFullscreenSlotId(slot.id);
                        }}
                        className="w-7 h-7 rounded-lg bg-black/65 border border-white/15 flex items-center justify-center text-white/80 hover:text-lime-200 hover:border-emerald-400/50 transition-all cursor-pointer"
                      >
                        <Maximize2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  <input
                    ref={(el) => {
                      fileInputsRef.current[slot.id] = el;
                    }}
                    type="file"
                    accept="video/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void assignAndAnalyzeVideo(slot.id, f);
                      e.target.value = '';
                    }}
                  />
                </div>
              );
            })}
          </div>
        </section>

        {/* RIGHT: Incident Queue Panel */}
        <aside className="xl:col-span-4 rounded-2xl bg-[#03120b]/90 border border-emerald-400/25 backdrop-blur-xl p-3.5 sm:p-4 flex flex-col gap-3 shadow-[0_20px_50px_-20px_rgba(16,185,129,0.28)]">
          <div className="flex items-center justify-between gap-2 pb-1">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-emerald-300" />
              <h2 className="text-base sm:text-lg font-black text-white tracking-tight">
                Incident Queue
              </h2>
              <span className="px-2 py-0.5 rounded-full bg-red-500 text-white text-[11px] font-black leading-none">
                {incidentQueue.length}
              </span>
            </div>
            {incidentQueue.length > 0 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIncidentQueue(clearIncidentMemory())}
                  className="text-[11px] font-semibold text-white/50 hover:text-red-300 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" /> Clear
                </button>
                <button
                  type="button"
                  onClick={() => onOpenWorkbench(incidentQueue[0].id)}
                  className="text-xs font-semibold text-emerald-300 hover:text-lime-200 inline-flex items-center gap-1 cursor-pointer"
                >
                  View All <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>

          <div className="space-y-3 overflow-y-auto max-h-[540px] pr-0.5 flex-1">
            {incidentQueue.length === 0 ? (
              <div className="h-full min-h-[260px] rounded-xl border border-dashed border-emerald-400/25 bg-black/30 flex flex-col items-center justify-center text-center p-6 gap-2">
                <CheckCircle2 className="w-8 h-8 text-emerald-400/60" />
                <p className="text-sm font-bold text-white/80">Queue Clear</p>
                <p className="text-xs text-white/45 max-w-[230px]">
                  Upload a video into any camera panel (C1–C4). All 7 agents analyze it automatically and log incidents here.
                </p>
              </div>
            ) : (
              incidentQueue.map((item) => {
                const sev = getSeverityPill(item);
                const camLabel = item.cameraId || 'CAM';
                return (
                  <div
                    key={item.id}
                    className={`p-3 rounded-xl border transition-all flex gap-3 ${sev.card}`}
                  >
                    {/* Evidence Thumbnail */}
                    <div className="w-24 sm:w-28 h-20 rounded-lg overflow-hidden border border-white/15 bg-black shrink-0">
                      {item.storyboardBase64 ? (
                        <img
                          src={`data:image/jpeg;base64,${item.storyboardBase64}`}
                          alt={`Evidence ${item.id}`}
                          className="w-full h-full object-cover block"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-white/30">
                          <Video className="w-5 h-5" />
                        </div>
                      )}
                    </div>

                    {/* Incident Summary */}
                    <div className="flex-1 min-w-0 flex flex-col justify-between gap-1.5">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-black ${sev.pill}`}
                          >
                            {sev.label}
                          </span>
                          <span className="text-[10px] font-mono text-white/55">
                            {formatClockTime(item.createdAt)}
                          </span>
                        </div>
                        <p className="text-xs sm:text-sm font-bold text-white truncate">
                          {item.report.caseType} – {camLabel}
                        </p>
                        <p className="text-[11px] text-white/65 line-clamp-2 leading-snug">
                          {item.report.summary}
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setIncidentQueue(deleteIncidentCase(item.id))}
                          title="Remove from queue"
                          className="text-[10px] font-mono text-white/40 hover:text-red-300 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" /> Remove
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenWorkbench(item.id)}
                          className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-white/10 hover:bg-emerald-500 hover:text-black border border-white/15 hover:border-emerald-400 text-[11px] font-bold text-white transition-all cursor-pointer"
                        >
                          Review <ArrowRight className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </aside>
      </div>

      {/* Selected Camera: Live 7-Agent Pipeline & Email Alert Dispatch */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <p className="text-xs font-mono uppercase tracking-widest text-emerald-300">
            Selected Feed: <strong>{selectedSlot.id}</strong>
          </p>
          <div className="flex items-center gap-1.5">
            {visibleSlots.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSelectedSlotId(s.id)}
                className={`px-2.5 py-1 rounded-full text-[10px] font-mono font-bold border transition-all cursor-pointer ${
                  s.id === selectedSlotId
                    ? 'bg-emerald-500 text-black border-emerald-400'
                    : 'bg-white/5 text-white/60 border-white/10 hover:border-emerald-400/40'
                }`}
              >
                {s.id}
              </button>
            ))}
          </div>
        </div>

        <AgentPipelinePanel
          agents={selectedSlot.agents}
          statusText={selectedSlot.statusText}
          isRunning={selectedSlot.isAnalyzing}
          recipientEmail={recipientEmail}
          onRecipientEmailChange={(email) => {
            setRecipientEmail(email);
            saveRecipientEmail(email);
          }}
          evidenceCase={selectedSlot.evidenceCase}
          onOpenWorkbench={onOpenWorkbench}
        />
      </div>

      {/* Fullscreen Feed Modal */}
      {fullscreenSlot && fullscreenSlot.videoUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setFullscreenSlotId(null)}
        >
          <div
            className="w-full max-w-5xl rounded-2xl overflow-hidden bg-[#04140c] border border-emerald-400/40 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 flex items-center justify-between border-b border-emerald-400/20">
              <div className="flex items-center gap-2">
                <span className="text-sm font-black text-white">
                  {fullscreenSlot.id}
                </span>
                {fullscreenSlot.evidenceCase && (
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/20 text-lime-200">
                    {fullscreenSlot.evidenceCase.report.caseType}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setFullscreenSlotId(null)}
                className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-white hover:bg-emerald-500 hover:text-black cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <video
              src={fullscreenSlot.videoUrl}
              controls
              autoPlay
              loop
              className="w-full max-h-[75vh] object-contain bg-black block"
            />
          </div>
        </div>
      )}
    </div>
  );
}
