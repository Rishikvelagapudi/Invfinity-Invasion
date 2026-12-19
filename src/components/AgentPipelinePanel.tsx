import React, { useState } from 'react';
import {
  BellRing,
  Brain,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileSearch,
  GitBranch,
  Loader2,
  Mail,
  ShieldAlert,
  Tag,
  AlertTriangle,
  Clock,
  Check,
} from 'lucide-react';
import { AgentId, AgentState, StoredEvidenceCase } from '../types';
import { buildAlertPayload, dispatchEmailAlert, saveRecipientEmail } from '../services/agentPipeline';

interface AgentPipelinePanelProps {
  agents: AgentState[];
  statusText: string;
  isRunning: boolean;
  recipientEmail: string;
  onRecipientEmailChange: (email: string) => void;
  evidenceCase: StoredEvidenceCase | null;
  onOpenWorkbench: (caseId: string) => void;
}

const AGENT_ICONS: Record<AgentId, React.ComponentType<{ className?: string }>> = {
  orchestrator: GitBranch,
  monitoring: Eye,
  classification: Tag,
  investigation: FileSearch,
  hindsight: Brain,
  prioritisation: ShieldAlert,
  alert: BellRing,
};

const priorityBadgeStyle = (level?: string) => {
  if (!level) return 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40';
  if (level.startsWith('P1')) return 'bg-red-500/20 text-red-300 border-red-400/50';
  if (level.startsWith('P2')) return 'bg-amber-500/20 text-amber-300 border-amber-400/50';
  if (level.startsWith('P3')) return 'bg-lime-500/20 text-lime-200 border-lime-400/40';
  return 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40';
};

export function AgentPipelinePanel({
  agents,
  statusText,
  isRunning,
  recipientEmail,
  onRecipientEmailChange,
  evidenceCase,
  onOpenWorkbench,
}: AgentPipelinePanelProps) {
  const [isSendingEmail, setIsSendingEmail] = useState(false);
  const [sendFeedback, setSendFeedback] = useState<{ sent: boolean; message: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const completedCount = agents.filter((a) => a.status === 'complete').length;
  const progressPct = Math.round((completedCount / Math.max(1, agents.length)) * 100);

  const handleSendAlert = async () => {
    if (!evidenceCase) return;
    setIsSendingEmail(true);
    setSendFeedback(null);
    const result = await dispatchEmailAlert(evidenceCase, recipientEmail);
    setSendFeedback({ sent: result.sent, message: result.message });
    setIsSendingEmail(false);
  };

  const getActiveAlert = () => {
    if (!evidenceCase) return null;
    return buildAlertPayload(evidenceCase, recipientEmail.trim());
  };

  const handleCopyAlert = async () => {
    const alert = getActiveAlert();
    if (!alert) return;
    try {
      await navigator.clipboard.writeText(`${alert.subject}\n\n${alert.bodyText}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  const handleDownloadStoryboard = () => {
    if (!evidenceCase?.storyboardBase64) return;
    const link = document.createElement('a');
    link.href = `data:image/jpeg;base64,${evidenceCase.storyboardBase64}`;
    link.download = `evidence-storyboard-${evidenceCase.id}.jpg`;
    link.click();
  };

  const activeAlert = getActiveAlert();
  const mailtoHref = activeAlert
    ? `mailto:${encodeURIComponent(recipientEmail.trim())}?subject=${encodeURIComponent(
        activeAlert.subject
      )}&body=${encodeURIComponent(activeAlert.bodyText)}`
    : '#';

  return (
    <div className="space-y-4 sm:space-y-5 text-left">
      {/* Orchestrator Progress Header */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[#04140c]/90 border border-emerald-400/30 backdrop-blur-xl shadow-[0_0_30px_rgba(16,185,129,0.12)] space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center shrink-0">
              {isRunning ? (
                <Loader2 className="w-5 h-5 text-emerald-300 animate-spin" />
              ) : (
                <CheckCircle2 className="w-5 h-5 text-lime-300" />
              )}
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-black uppercase tracking-wider text-white">
                7-Agent Autonomous Investigation Pipeline
              </h3>
              <p className="text-[11px] sm:text-xs font-mono text-emerald-300/85">{statusText}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 self-start sm:self-center">
            {evidenceCase && (
              <span
                className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider border ${priorityBadgeStyle(
                  evidenceCase.priority.level
                )}`}
              >
                {evidenceCase.priority.level}
              </span>
            )}
            <span className="px-2.5 py-1 rounded-full text-[10px] font-mono font-bold bg-black/50 border border-emerald-400/30 text-lime-200">
              {completedCount}/{agents.length} Active
            </span>
          </div>
        </div>
        <div className="w-full h-2 rounded-full bg-black/60 border border-white/10 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-teal-400 via-emerald-400 to-lime-300 transition-all duration-500"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* 7 Agent Status Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {agents.map((agent) => {
          const Icon = AGENT_ICONS[agent.id];
          const isActive = agent.status === 'running';
          const isDone = agent.status === 'complete';
          const isErr = agent.status === 'error';
          const durationMs =
            agent.startedAt && agent.completedAt ? agent.completedAt - agent.startedAt : null;

          return (
            <div
              key={agent.id}
              className={`p-3.5 sm:p-4 rounded-2xl border transition-all backdrop-blur-md ${
                isActive
                  ? 'bg-emerald-500/15 border-lime-300/60 shadow-[0_0_25px_rgba(200,240,60,0.18)]'
                  : isDone
                  ? 'bg-[#04140c]/85 border-emerald-400/35'
                  : isErr
                  ? 'bg-red-500/10 border-red-400/40'
                  : 'bg-white/[0.03] border-white/10 opacity-75'
              }`}
            >
              <div className="flex items-start gap-3">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                    isActive
                      ? 'bg-lime-400/20 border-lime-300/50 text-lime-200'
                      : isDone
                      ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'
                      : isErr
                      ? 'bg-red-500/20 border-red-400/40 text-red-300'
                      : 'bg-white/5 border-white/10 text-white/40'
                  }`}
                >
                  {isActive ? <Loader2 className="w-4 h-4 animate-spin" /> : <Icon className="w-4 h-4" />}
                </div>
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-[10px] font-mono font-black uppercase px-1.5 py-0.5 rounded bg-black/60 border border-emerald-400/30 text-emerald-300 shrink-0">
                        Agent {agent.number}
                      </span>
                      <h4 className="text-xs sm:text-sm font-bold text-white truncate">{agent.name}</h4>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {durationMs !== null && (
                        <span className="text-[10px] font-mono text-white/40 flex items-center gap-0.5">
                          <Clock className="w-2.5 h-2.5" />
                          {(durationMs / 1000).toFixed(1)}s
                        </span>
                      )}
                      <span
                        className={`text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full ${
                          isActive
                            ? 'bg-lime-300 text-black'
                            : isDone
                            ? 'bg-emerald-500/25 text-emerald-200'
                            : isErr
                            ? 'bg-red-500/30 text-red-200'
                            : 'bg-white/10 text-white/50'
                        }`}
                      >
                        {isActive ? 'Running' : isDone ? 'Done' : isErr ? 'Error' : 'Queued'}
                      </span>
                    </div>
                  </div>
                  <p className="text-[10px] sm:text-[11px] text-white/45 leading-snug">
                    {agent.responsibility}
                  </p>
                  <p
                    className={`text-[11px] sm:text-xs font-mono leading-relaxed pt-0.5 ${
                      isErr ? 'text-red-300' : isDone ? 'text-emerald-200' : isActive ? 'text-lime-200' : 'text-white/35'
                    }`}
                  >
                    {agent.summary}
                  </p>
                  {agent.details && agent.details.length > 0 && (
                    <ul className="space-y-0.5 pt-1">
                      {agent.details.map((d, idx) => (
                        <li key={idx} className="text-[10px] text-white/55 truncate">
                          • {d}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Agent 7: Alert & Response Dispatch + Evidence Workbench Link */}
      {evidenceCase && activeAlert && (
        <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-[#062013] via-[#04140c] to-[#020d07] border border-emerald-400/45 space-y-4 shadow-[0_10px_40px_-15px_rgba(16,185,129,0.45)]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2 flex-wrap">
                <BellRing className="w-4 h-4 text-lime-300" />
                <h4 className="text-xs sm:text-sm font-black uppercase tracking-wider text-white">
                  Agent 7: Email Alert &amp; Evidence Workbench
                </h4>
              </div>
              <p className="text-[11px] sm:text-xs text-white/60">
                Case <strong className="text-emerald-300 font-mono">{evidenceCase.id}</strong> is archived with its
                3×3 evidence clip storyboard and complete multi-agent report.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenWorkbench(evidenceCase.id)}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-gradient-to-r from-teal-400 via-emerald-400 to-lime-300 text-black font-black uppercase text-[11px] sm:text-xs tracking-wider shadow-[0_0_20px_rgba(16,185,129,0.4)] hover:scale-105 transition-all cursor-pointer shrink-0"
            >
              <span>Open Evidence Workbench</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Evidence Storyboard Preview + Direct Link */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
            {evidenceCase.storyboardBase64 && (
              <div className="rounded-xl overflow-hidden border border-emerald-400/30 bg-black/60">
                <img
                  src={`data:image/jpeg;base64,${evidenceCase.storyboardBase64}`}
                  alt="Evidence video storyboard"
                  className="w-full h-auto block"
                />
                <div className="px-3 py-1.5 flex items-center justify-between text-[10px] font-mono text-emerald-300 bg-[#020d07]">
                  <span>Clip Evidence ({evidenceCase.timestamps.length} frames)</span>
                  <button
                    type="button"
                    onClick={handleDownloadStoryboard}
                    className="inline-flex items-center gap-1 hover:text-lime-200 cursor-pointer"
                  >
                    <Download className="w-3 h-3" /> Save
                  </button>
                </div>
              </div>
            )}

            <div className="lg:col-span-2 space-y-3">
              {/* Workbench Link Box */}
              <div className="p-2.5 rounded-xl bg-black/50 border border-emerald-400/25 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-[9px] font-mono uppercase tracking-widest text-emerald-400/80 block">
                    Evidence Workbench Link (Included in Email Alert)
                  </span>
                  <a
                    href={activeAlert.workbenchUrl}
                    onClick={(e) => {
                      e.preventDefault();
                      onOpenWorkbench(evidenceCase.id);
                    }}
                    className="text-xs font-mono text-lime-200 hover:underline truncate block"
                  >
                    {activeAlert.workbenchUrl}
                  </a>
                </div>
              </div>

              {/* Recipient Email & Action Buttons */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <div className="relative flex-1">
                  <Mail className="w-4 h-4 text-emerald-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="email"
                    value={recipientEmail}
                    onChange={(e) => {
                      onRecipientEmailChange(e.target.value);
                      saveRecipientEmail(e.target.value);
                    }}
                    placeholder="Enter recipient email for alert (e.g. officer@dept.gov)"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-black/60 border border-emerald-400/30 text-xs sm:text-sm text-white placeholder-white/35 focus:outline-none focus:border-lime-300"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleSendAlert}
                  disabled={isSendingEmail || !recipientEmail.trim()}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-500 text-black font-black uppercase text-[11px] tracking-wider hover:bg-lime-300 transition-all disabled:opacity-50 cursor-pointer shrink-0"
                >
                  {isSendingEmail ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mail className="w-3.5 h-3.5" />}
                  <span>{isSendingEmail ? 'Sending...' : 'Send Alert'}</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={mailtoHref}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 border border-emerald-400/30 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/20 transition-all"
                >
                  <ExternalLink className="w-3 h-3" /> Open in Mail App
                </a>
                <button
                  type="button"
                  onClick={handleCopyAlert}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 border border-emerald-400/30 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/20 transition-all cursor-pointer"
                >
                  {copied ? <Check className="w-3 h-3 text-lime-300" /> : <Copy className="w-3 h-3" />}
                  <span>{copied ? 'Copied!' : 'Copy Alert Message'}</span>
                </button>
                {evidenceCase.storyboardBase64 && (
                  <button
                    type="button"
                    onClick={handleDownloadStoryboard}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 border border-emerald-400/30 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/20 transition-all cursor-pointer"
                  >
                    <Download className="w-3 h-3" /> Download Evidence Clip Sheet
                  </button>
                )}
              </div>

              {(sendFeedback || evidenceCase.alert?.statusMessage) && (
                <div
                  className={`p-2.5 rounded-xl border text-[11px] flex items-start gap-2 ${
                    (sendFeedback ? sendFeedback.sent : evidenceCase.alert?.sent)
                      ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                      : 'bg-amber-500/10 border-amber-400/30 text-amber-200'
                  }`}
                >
                  {(sendFeedback ? sendFeedback.sent : evidenceCase.alert?.sent) ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-lime-300" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-300" />
                  )}
                  <span>{sendFeedback ? sendFeedback.message : evidenceCase.alert?.statusMessage}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
