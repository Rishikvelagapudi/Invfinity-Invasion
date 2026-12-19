import React, { useState } from 'react';
import {
  Activity,
  ArrowLeft,
  BellRing,
  Brain,
  CheckCircle2,
  ChevronRight,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  Mail,
  MessageSquare,
  Printer,
  ShieldAlert,
  Users,
  Check,
  AlertTriangle,
} from 'lucide-react';
import { DynamicQA, StoredEvidenceCase } from '../types';
import {
  getEvidenceCaseById,
  loadIncidentMemory,
  saveIncidentCase,
} from '../services/agentPipeline';
import { askEvidenceQuestion } from '../services/geminiService';

interface EvidenceWorkbenchProps {
  caseId: string;
  onBackToDashboard: () => void;
  onSelectCase: (caseId: string) => void;
}

const priorityBadgeClass = (level: string) => {
  if (level.startsWith('P1')) return 'bg-red-500/20 text-red-300 border-red-400/50';
  if (level.startsWith('P2')) return 'bg-amber-500/20 text-amber-300 border-amber-400/50';
  if (level.startsWith('P3')) return 'bg-lime-500/20 text-lime-200 border-lime-400/40';
  return 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40';
};

export function EvidenceWorkbench({
  caseId,
  onBackToDashboard,
  onSelectCase,
}: EvidenceWorkbenchProps) {
  const [evidenceCase, setEvidenceCase] = useState<StoredEvidenceCase | null>(() =>
    getEvidenceCaseById(caseId)
  );
  const [question, setQuestion] = useState('');
  const [isAsking, setIsAsking] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const allCases = loadIncidentMemory();

  React.useEffect(() => {
    setEvidenceCase(getEvidenceCaseById(caseId));
    setAskError(null);
  }, [caseId]);

  const handleAsk = async () => {
    if (!evidenceCase || !question.trim()) return;
    const q = question.trim();
    setQuestion('');
    setAskError(null);
    setIsAsking(true);
    try {
      const answer = (await askEvidenceQuestion(evidenceCase.report, q)) || '';
      const updatedQA: DynamicQA[] = [...(evidenceCase.customQA || []), { question: q, answer }];
      const updatedCase = { ...evidenceCase, customQA: updatedQA };
      setEvidenceCase(updatedCase);
      saveIncidentCase(updatedCase);
    } catch (err: any) {
      setAskError(err?.message || 'Failed to answer question.');
    } finally {
      setIsAsking(false);
    }
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {}
  };

  const handleDownloadStoryboard = () => {
    if (!evidenceCase?.storyboardBase64) return;
    const link = document.createElement('a');
    link.href = `data:image/jpeg;base64,${evidenceCase.storyboardBase64}`;
    link.download = `evidence-storyboard-${evidenceCase.id}.jpg`;
    link.click();
  };

  if (!evidenceCase) {
    return (
      <div className="min-h-screen bg-[#020d07] text-white p-6 sm:p-10">
        <div className="max-w-4xl mx-auto space-y-6">
          <button
            type="button"
            onClick={onBackToDashboard}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/10 border border-emerald-400/30 text-xs uppercase tracking-wider text-emerald-200 hover:bg-emerald-500/20 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Dashboard
          </button>

          <div className="p-8 rounded-3xl bg-[#04140c] border border-emerald-400/30 space-y-3 text-center">
            <AlertTriangle className="w-10 h-10 text-amber-300 mx-auto" />
            <h1 className="text-2xl font-black text-white">Evidence Case Not Found</h1>
            <p className="text-sm text-white/60 max-w-lg mx-auto">
              Case <span className="font-mono text-emerald-300">{caseId}</span> is not stored in this browser&apos;s
              Evidence Workbench memory. Upload a video in the dashboard to generate a new case report.
            </p>
          </div>

          {allCases.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-xs font-black uppercase tracking-widest text-emerald-300">
                Available Cases in Hindsight Memory ({allCases.length})
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {allCases.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onSelectCase(c.id)}
                    className="p-4 rounded-2xl bg-[#04140c] border border-emerald-400/25 hover:border-lime-300/60 text-left space-y-1 transition-all cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-mono text-lime-200 font-bold">{c.id}</span>
                      <span className={`px-2 py-0.5 rounded-full text-[9px] font-black border ${priorityBadgeClass(c.priority.level)}`}>
                        {c.priority.level}
                      </span>
                    </div>
                    <p className="text-sm font-bold text-white">{c.report.caseType} — {c.fileName}</p>
                    <p className="text-xs text-white/50 line-clamp-2">{c.report.summary}</p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  const { report, priority, hindsightMatches, agents, alert } = evidenceCase;

  return (
    <div className="min-h-screen bg-[#020d07] text-white font-sans">
      {/* Standalone Workbench Header */}
      <header className="sticky top-0 z-40 bg-[#020d07]/90 backdrop-blur-xl border-b border-emerald-400/25 print:hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBackToDashboard}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 border border-emerald-400/30 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/20 cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Dashboard
            </button>
            <div className="min-w-0">
              <p className="text-[10px] font-mono uppercase tracking-[0.25em] text-emerald-400">
                Response Innovator • Evidence Workbench
              </p>
              <h1 className="text-sm sm:text-lg font-black text-white truncate">
                Case {evidenceCase.id} — {report.caseType}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <span
              className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider border ${priorityBadgeClass(
                priority.level
              )}`}
            >
              {priority.level} ({priority.score}/100)
            </span>
            <button
              type="button"
              onClick={handleCopyUrl}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 border border-emerald-400/30 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/20 cursor-pointer"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5 text-lime-300" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedLink ? 'Link Copied' : 'Copy Link'}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-gradient-to-r from-teal-400 via-emerald-400 to-lime-300 text-black text-[11px] font-black uppercase tracking-wider cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> Print / PDF
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6">
        {/* Top Metadata & Executive Summary */}
        <section className="p-5 sm:p-7 rounded-3xl bg-[#04140c] border border-emerald-400/30 space-y-5 shadow-[0_20px_50px_-20px_rgba(16,185,129,0.35)]">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-emerald-300">
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/30">
                  {report.caseType}
                </span>
                <span className="text-white/50 flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" /> {new Date(evidenceCase.createdAt).toLocaleString()}
                </span>
                <span className="text-white/50">
                  {evidenceCase.fileName} ({evidenceCase.fileSizeMB.toFixed(2)} MB)
                </span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                Complete Forensic Evidence Report
              </h2>
              <p className="text-sm sm:text-base text-white/80 leading-relaxed max-w-3xl">
                {report.summary}
              </p>
            </div>

            {/* Key Metric Pills */}
            <div className="grid grid-cols-3 gap-2 sm:gap-3 shrink-0">
              <div className="p-3 rounded-2xl bg-black/50 border border-emerald-400/25 text-center">
                <p className="text-[9px] uppercase font-mono text-white/50">Risk</p>
                <p className="text-sm sm:text-base font-black text-lime-200">{report.scores.riskLevel}</p>
              </div>
              <div className="p-3 rounded-2xl bg-black/50 border border-emerald-400/25 text-center">
                <p className="text-[9px] uppercase font-mono text-white/50">Suspicion</p>
                <p className="text-sm sm:text-base font-black text-emerald-300">
                  {Math.round(report.scores.suspicion * 100)}%
                </p>
              </div>
              <div className="p-3 rounded-2xl bg-black/50 border border-emerald-400/25 text-center">
                <p className="text-[9px] uppercase font-mono text-white/50">Confidence</p>
                <p className="text-sm sm:text-base font-black text-teal-300">
                  {Math.round(report.scores.confidence * 100)}%
                </p>
              </div>
            </div>
          </div>

          {/* Priority SLA + Actions */}
          <div className="p-4 rounded-2xl bg-black/40 border border-emerald-400/20 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="text-[10px] font-black uppercase tracking-widest text-emerald-300 flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5" /> Agent 6 Prioritisation Decision — SLA: {priority.sla}
              </p>
              <p className="text-xs text-white/70">{priority.reasons.join(' • ')}</p>
            </div>
          </div>
        </section>

        {/* Main 2-Column Content */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left 2 Columns: Evidence Clip Storyboard, Timeline, Narrative, Observations, Q&A */}
          <div className="lg:col-span-2 space-y-6">
            {/* Evidence Storyboard Clip Sheet */}
            {evidenceCase.storyboardBase64 && (
              <section className="p-5 rounded-3xl bg-[#04140c] border border-emerald-400/25 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h3 className="text-xs font-black uppercase tracking-widest text-emerald-300">
                    Evidence Clip Keyframe Storyboard ({evidenceCase.timestamps.length} Frames)
                  </h3>
                  <button
                    type="button"
                    onClick={handleDownloadStoryboard}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-emerald-400/30 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/20 cursor-pointer print:hidden"
                  >
                    <Download className="w-3.5 h-3.5" /> Download Snapshot
                  </button>
                </div>
                <img
                  src={`data:image/jpeg;base64,${evidenceCase.storyboardBase64}`}
                  alt="3x3 Forensic Evidence Storyboard"
                  className="w-full h-auto rounded-2xl border border-emerald-400/30 block"
                />
              </section>
            )}

            {/* Official Incident Narrative */}
            <section className="p-5 rounded-3xl bg-[#04140c] border border-emerald-400/25 space-y-3">
              <h3 className="text-xs font-black uppercase tracking-widest text-emerald-300 flex items-center gap-2">
                <FileText className="w-4 h-4" /> Official Incident Narrative &amp; Conclusion
              </h3>
              <p className="text-sm text-white/85 leading-relaxed font-serif italic">
                {report.factStory}
              </p>
              <div className="pt-3 border-t border-white/10">
                <p className="text-[10px] font-mono uppercase tracking-widest text-white/45 mb-1">
                  Final Forensic Conclusion
                </p>
                <p className="text-sm text-lime-200 font-medium">{report.conclusion}</p>
              </div>
            </section>

            {/* Chronological Timeline */}
            <section className="p-5 rounded-3xl bg-[#04140c] border border-emerald-400/25 space-y-3">
              <h3 className="text-xs font-black uppercase tracking-widest text-emerald-300 flex items-center gap-2">
                <Activity className="w-4 h-4" /> Event Timeline
              </h3>
              <div className="space-y-2.5">
                {report.timeline.map((item, idx) => (
                  <div
                    key={idx}
                    className="flex items-start gap-3 p-3 rounded-2xl bg-black/40 border border-white/5"
                  >
                    <span className="px-2 py-0.5 rounded-lg bg-emerald-500/20 border border-emerald-400/30 text-[11px] font-mono font-bold text-lime-200 shrink-0">
                      {item.time}
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs sm:text-sm text-white/85">{item.event}</p>
                    </div>
                    <span className="text-[10px] font-mono text-white/45 shrink-0">
                      {Math.round(item.confidence * 100)}%
                    </span>
                  </div>
                ))}
              </div>
            </section>

            {/* Entities & Observations */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <section className="p-5 rounded-3xl bg-[#04140c] border border-emerald-400/25 space-y-3">
                <h3 className="text-xs font-black uppercase tracking-widest text-emerald-300 flex items-center gap-2">
                  <Users className="w-4 h-4" /> Identified Entities
                </h3>
                {(['suspects', 'victims', 'witnesses'] as const).map((group) => (
                  <div key={group} className="space-y-1">
                    <p className="text-[10px] font-mono uppercase text-white/45">{group}</p>
                    {report.entities[group].length > 0 ? (
                      <ul className="space-y-1">
                        {report.entities[group].map((entry, idx) => (
                          <li key={idx} className="text-xs text-white/80 bg-black/35 px-2.5 py-1.5 rounded-lg">
                            {entry}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-xs text-white/30 italic">None identified</p>
                    )}
                  </div>
                ))}
              </section>

              <section className="p-5 rounded-3xl bg-[#04140c] border border-emerald-400/25 space-y-3">
                <h3 className="text-xs font-black uppercase tracking-widest text-emerald-300">
                  Key Forensic Observations
                </h3>
                <ul className="space-y-1.5">
                  {report.observations.map((obs, idx) => (
                    <li key={idx} className="text-xs text-white/80 leading-relaxed flex gap-2">
                      <span className="text-emerald-400 font-bold">•</span>
                      <span>{obs}</span>
                    </li>
                  ))}
                </ul>
              </section>
            </div>

            {/* Interactive Follow-up Q&A */}
            <section className="p-5 rounded-3xl bg-[#04140c] border border-emerald-400/25 space-y-4">
              <h3 className="text-xs font-black uppercase tracking-widest text-emerald-300 flex items-center gap-2">
                <MessageSquare className="w-4 h-4" /> Investigation Q&amp;A (Groq AI)
              </h3>
              <div className="space-y-2.5">
                {report.dynamicQA.map((qa, i) => (
                  <div key={i} className="p-3 rounded-2xl bg-black/40 border border-white/5 space-y-1">
                    <p className="text-xs font-bold text-lime-200">Q: {qa.question}</p>
                    <p className="text-xs sm:text-sm text-white/75 leading-relaxed">A: {qa.answer}</p>
                  </div>
                ))}
                {(evidenceCase.customQA || []).map((qa, i) => (
                  <div
                    key={`c-${i}`}
                    className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-400/30 space-y-1"
                  >
                    <p className="text-xs font-bold text-emerald-200">Officer: {qa.question}</p>
                    <p className="text-xs sm:text-sm text-white/85 leading-relaxed">
                      Response Innovator: {qa.answer}
                    </p>
                  </div>
                ))}
              </div>
              {askError && <p className="text-xs text-red-300">{askError}</p>}
              <div className="flex items-center gap-2 pt-2 border-t border-white/10 print:hidden">
                <input
                  type="text"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleAsk()}
                  placeholder="Ask a follow-up question about this evidence..."
                  className="flex-1 bg-black/50 border border-emerald-400/30 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-white placeholder-white/35 focus:outline-none focus:border-lime-300"
                />
                <button
                  type="button"
                  onClick={handleAsk}
                  disabled={isAsking || !question.trim()}
                  className="px-4 py-2.5 rounded-xl bg-emerald-500 text-black font-black hover:bg-lime-300 transition-all disabled:opacity-50 cursor-pointer"
                >
                  {isAsking ? <Loader2 className="w-4 h-4 animate-spin" /> : <ChevronRight className="w-4 h-4" />}
                </button>
              </div>
            </section>
          </div>

          {/* Right Column: Hindsight Memory, 7-Agent Audit Trail, Alert Dispatch Summary */}
          <div className="space-y-6">
            {/* Hindsight Memory */}
            <section className="p-5 rounded-3xl bg-[#04140c] border border-emerald-400/25 space-y-3">
              <h3 className="text-xs font-black uppercase tracking-widest text-emerald-300 flex items-center gap-2">
                <Brain className="w-4 h-4" /> Agent 4: Hindsight Memory
              </h3>
              {hindsightMatches.length > 0 ? (
                <div className="space-y-2">
                  {hindsightMatches.map((m) => (
                    <button
                      key={m.caseId}
                      type="button"
                      onClick={() => onSelectCase(m.caseId)}
                      className="w-full p-3 rounded-2xl bg-black/45 border border-emerald-400/20 hover:border-lime-300/60 text-left space-y-1 transition-all cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-mono text-lime-200 font-bold">{m.caseId}</span>
                        <span className="text-[10px] font-mono text-emerald-300">
                          {Math.round(m.similarity * 100)}% match
                        </span>
                      </div>
                      <p className="text-xs font-semibold text-white">{m.caseType} ({m.riskLevel})</p>
                      <p className="text-[11px] text-white/55 line-clamp-2">{m.summary}</p>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-white/55">
                  No matching prior cases in memory. This case has been indexed for future hindsight correlation.
                </p>
              )}
            </section>

            {/* 7-Agent Audit Trail */}
            <section className="p-5 rounded-3xl bg-[#04140c] border border-emerald-400/25 space-y-3">
              <h3 className="text-xs font-black uppercase tracking-widest text-emerald-300">
                7-Agent Execution Audit Trail
              </h3>
              <div className="space-y-2">
                {agents.map((a) => (
                  <div key={a.id} className="p-2.5 rounded-xl bg-black/40 border border-white/5 space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-white flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        Agent {a.number}: {a.name}
                      </span>
                    </div>
                    <p className="text-[11px] text-emerald-200/80 font-mono">{a.summary}</p>
                  </div>
                ))}
              </div>
            </section>

            {/* Alert Message Record */}
            {alert && (
              <section className="p-5 rounded-3xl bg-[#04140c] border border-emerald-400/25 space-y-3">
                <h3 className="text-xs font-black uppercase tracking-widest text-emerald-300 flex items-center gap-2">
                  <BellRing className="w-4 h-4" /> Agent 7: Alert Dispatch Log
                </h3>
                <p className="text-[11px] text-white/70">{alert.statusMessage}</p>
                <div className="p-3 rounded-xl bg-black/50 border border-white/10 text-[10px] font-mono text-white/70 whitespace-pre-wrap max-h-56 overflow-y-auto">
                  {alert.bodyText}
                </div>
                <a
                  href={`mailto:${encodeURIComponent(alert.recipientEmail || '')}?subject=${encodeURIComponent(
                    alert.subject
                  )}&body=${encodeURIComponent(alert.bodyText)}`}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-xs font-bold text-emerald-200 hover:bg-emerald-500/30 print:hidden"
                >
                  <Mail className="w-3.5 h-3.5" /> Open Alert in Mail App <ExternalLink className="w-3 h-3" />
                </a>
              </section>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
