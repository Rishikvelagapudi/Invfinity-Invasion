import {
  AgentId,
  AgentState,
  AlertDispatch,
  HindsightMatch,
  InvestigationReport,
  PriorityDecision,
  StoredEvidenceCase,
} from '../types';
import { buildVideoStoryboard, analyzeVideoStoryboard } from './geminiService';

const MEMORY_KEY = 'ri_incident_memory_v1';
const RECIPIENT_KEY = 'ri_alert_recipient_v1';
const MAX_STORED_CASES = 12;

export const createInitialAgents = (): AgentState[] => [
  {
    id: 'orchestrator',
    number: 5,
    name: 'Orchestrator Agent',
    responsibility: 'Manage and coordinate all agents across the forensic pipeline.',
    status: 'pending',
    summary: 'Waiting for video evidence input.',
  },
  {
    id: 'monitoring',
    number: 1,
    name: 'Camera / Video Monitoring Agent',
    responsibility: 'Monitor uploaded video frames and detect suspicious activities.',
    status: 'pending',
    summary: 'Queued for storyboard extraction and visual scan.',
  },
  {
    id: 'classification',
    number: 2,
    name: 'Incident Classification Agent',
    responsibility: 'Understand and classify what type of incident occurred.',
    status: 'pending',
    summary: 'Awaiting visual detections from Monitoring Agent.',
  },
  {
    id: 'investigation',
    number: 3,
    name: 'Investigation Agent',
    responsibility: 'Collect detailed timeline, entities, observations, and narrative.',
    status: 'pending',
    summary: 'Awaiting incident classification.',
  },
  {
    id: 'hindsight',
    number: 4,
    name: 'Hindsight Memory Agent',
    responsibility: 'Learn from previous incident experiences stored in memory.',
    status: 'pending',
    summary: 'Ready to correlate against past incidents.',
  },
  {
    id: 'prioritisation',
    number: 6,
    name: 'Prioritisation Agent',
    responsibility: 'Decide which incident needs immediate response attention.',
    status: 'pending',
    summary: 'Awaiting investigation & memory signals.',
  },
  {
    id: 'alert',
    number: 7,
    name: 'Alert & Response Agent',
    responsibility: 'Initiate response, build Evidence Workbench link, and dispatch email alert.',
    status: 'pending',
    summary: 'Awaiting priority decision.',
  },
];

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const generateCaseId = () => {
  const stamp = new Date().toISOString().replace(/[-:TZ.]/g, '').slice(2, 12);
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `RI-${stamp}-${rand}`;
};

export const getSavedRecipientEmail = (): string => {
  try {
    return localStorage.getItem(RECIPIENT_KEY) || '';
  } catch {
    return '';
  }
};

export const saveRecipientEmail = (email: string) => {
  try {
    localStorage.setItem(RECIPIENT_KEY, email);
  } catch {}
};

const caseSignature = (c: StoredEvidenceCase) =>
  `${String(c.fileName || '').trim().toLowerCase()}|${Number(c.fileSizeMB || 0).toFixed(2)}`;

const deduplicateCases = (cases: StoredEvidenceCase[]): StoredEvidenceCase[] => {
  const seen = new Set<string>();
  const unique: StoredEvidenceCase[] = [];
  for (const item of cases) {
    if (!item || !item.id) continue;
    const sig = caseSignature(item);
    if (seen.has(item.id) || seen.has(sig)) continue;
    seen.add(item.id);
    seen.add(sig);
    unique.push(item);
  }
  return unique;
};

export const loadIncidentMemory = (): StoredEvidenceCase[] => {
  try {
    const raw = localStorage.getItem(MEMORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const deduped = deduplicateCases(parsed);
    if (deduped.length !== parsed.length) {
      localStorage.setItem(MEMORY_KEY, JSON.stringify(deduped));
    }
    return deduped;
  } catch {
    return [];
  }
};

export const saveIncidentCase = (entry: StoredEvidenceCase) => {
  const entrySig = caseSignature(entry);
  try {
    const existing = loadIncidentMemory().filter(
      (c) => c.id !== entry.id && caseSignature(c) !== entrySig
    );
    const updated = [entry, ...existing].slice(0, MAX_STORED_CASES);
    localStorage.setItem(MEMORY_KEY, JSON.stringify(updated));
  } catch {
    // If localStorage quota is tight, strip older storyboards and retry
    try {
      const existing = loadIncidentMemory()
        .filter((c) => c.id !== entry.id && caseSignature(c) !== entrySig)
        .slice(0, 6)
        .map((c, idx) => (idx > 1 ? { ...c, storyboardBase64: '' } : c));
      localStorage.setItem(MEMORY_KEY, JSON.stringify([entry, ...existing]));
    } catch {}
  }
};

export const deleteIncidentCase = (caseId: string): StoredEvidenceCase[] => {
  try {
    const updated = loadIncidentMemory().filter((c) => c.id !== caseId);
    localStorage.setItem(MEMORY_KEY, JSON.stringify(updated));
    return updated;
  } catch {
    return [];
  }
};

export const clearIncidentMemory = (): StoredEvidenceCase[] => {
  try {
    localStorage.removeItem(MEMORY_KEY);
  } catch {}
  return [];
};

export const getEvidenceCaseById = (caseId: string): StoredEvidenceCase | null => {
  return loadIncidentMemory().find((c) => c.id === caseId) || null;
};

const extractKeywords = (report: InvestigationReport): Set<string> => {
  const stopWords = new Set([
    'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'were', 'was',
    'are', 'have', 'has', 'been', 'video', 'frame', 'frames', 'timestamp', 'scene',
    'visible', 'observed', 'evidence', 'report', 'none', 'no', 'not',
  ]);
  const text = [
    report.caseType,
    report.summary,
    report.factStory,
    ...report.observations,
    ...report.entities.suspects,
    ...report.entities.victims,
  ]
    .join(' ')
    .toLowerCase();

  const words = text.match(/[a-z]{4,}/g) || [];
  return new Set(words.filter((w) => !stopWords.has(w)));
};

export const findHindsightMatches = (
  report: InvestigationReport,
  history: StoredEvidenceCase[]
): HindsightMatch[] => {
  const currentKeywords = extractKeywords(report);
  const currentType = report.caseType.toLowerCase();

  return history
    .map((past) => {
      const pastKeywords = extractKeywords(past.report);
      const shared: string[] = [];
      currentKeywords.forEach((kw) => {
        if (pastKeywords.has(kw)) shared.push(kw);
      });

      const typeMatch = past.report.caseType.toLowerCase() === currentType;
      const denom = Math.max(4, Math.min(currentKeywords.size, pastKeywords.size) || 4);
      let sim = shared.length / denom;
      if (typeMatch) sim += 0.25;
      sim = Math.min(0.99, Number(sim.toFixed(2)));

      return {
        caseId: past.id,
        createdAt: past.createdAt,
        fileName: past.fileName,
        caseType: past.report.caseType,
        riskLevel: past.report.scores.riskLevel,
        similarity: sim,
        sharedSignals: shared.slice(0, 6),
        summary: past.report.summary,
      };
    })
    .filter((m) => m.similarity >= 0.22 || m.sharedSignals.length >= 2)
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, 3);
};

export const computePriority = (
  report: InvestigationReport,
  matches: HindsightMatch[]
): PriorityDecision => {
  const suspicion = Number(report.scores.suspicion || 0);
  const risk = report.scores.riskLevel;
  const type = report.caseType.toLowerCase();

  let score = Math.round(suspicion * 55);
  if (risk === 'HIGH') score += 35;
  else if (risk === 'MEDIUM') score += 20;
  else score += 5;

  const severeTypes = ['theft', 'harassment', 'accident', 'violence', 'assault', 'weapon', 'fire'];
  const reasons: string[] = [];

  if (severeTypes.some((t) => type.includes(t))) {
    score += 12;
    reasons.push(`Classified incident type "${report.caseType}" requires elevated response.`);
  } else {
    reasons.push(`Classified as "${report.caseType}" with risk level ${risk}.`);
  }

  reasons.push(`AI suspicion score measured at ${Math.round(suspicion * 100)}%.`);

  const highRecurrence = matches.filter((m) => m.riskLevel === 'HIGH' || m.riskLevel === 'MEDIUM');
  if (highRecurrence.length > 0) {
    score += 10;
    reasons.push(
      `Hindsight memory matched ${highRecurrence.length} similar past incident(s) — repeat pattern boost applied.`
    );
  } else if (matches.length > 0) {
    reasons.push(`Hindsight memory found ${matches.length} comparable past recording(s).`);
  } else {
    reasons.push('No prior matching incidents found in hindsight memory.');
  }

  score = Math.max(5, Math.min(100, score));

  if (score >= 75) {
    return {
      level: 'P1 - CRITICAL',
      score,
      sla: 'Immediate (< 5 min)',
      reasons,
      recommendedActions: [
        'Dispatch immediate email alert with Evidence Workbench link to duty supervisor.',
        'Preserve full original video clip and extracted storyboard evidence.',
        'Review suspects/timeline immediately in the Evidence Workbench.',
      ],
    };
  }
  if (score >= 52) {
    return {
      level: 'P2 - HIGH',
      score,
      sla: 'Urgent (< 15 min)',
      reasons,
      recommendedActions: [
        'Send alert email with Evidence Workbench link for officer verification.',
        'Cross-check flagged timestamps against nearby cameras or witnesses.',
      ],
    };
  }
  if (score >= 28) {
    return {
      level: 'P3 - MEDIUM',
      score,
      sla: 'Standard (< 1 hr)',
      reasons,
      recommendedActions: [
        'Log incident inside Evidence Workbench and notify assigned reviewer.',
        'Track pattern in Hindsight Memory for recurrence monitoring.',
      ],
    };
  }
  return {
    level: 'P4 - LOW',
    score,
    sla: 'Routine (No immediate dispatch)',
    reasons,
    recommendedActions: [
      'Archive report in Evidence Workbench for audit completeness.',
      'Retain entry in Hindsight Memory as baseline context.',
    ],
  };
};

export const buildAlertPayload = (
  caseData: Omit<StoredEvidenceCase, 'alert'>,
  recipientEmail: string
): AlertDispatch => {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const workbenchUrl = `${origin}/workbench/${caseData.id}`;
  const timelinePreview = caseData.report.timeline
    .slice(0, 5)
    .map((t) => `  • [${t.time}] ${t.event}`)
    .join('\n');

  const subject = `[${caseData.priority.level}] ${caseData.report.caseType} Detected — Case ${caseData.id}`;
  const bodyText = [
    `RESPONSE INNOVATOR — AUTOMATED AGENT ALERT`,
    `==========================================`,
    `Case ID:        ${caseData.id}`,
    `Priority:       ${caseData.priority.level} (Score: ${caseData.priority.score}/100 | SLA: ${caseData.priority.sla})`,
    `Incident Type:  ${caseData.report.caseType}`,
    `Risk Level:     ${caseData.report.scores.riskLevel} (Suspicion: ${Math.round(caseData.report.scores.suspicion * 100)}% | Confidence: ${Math.round(caseData.report.scores.confidence * 100)}%)`,
    `Evidence File:  ${caseData.fileName} (${caseData.fileSizeMB.toFixed(2)} MB | ${caseData.timestamps.length} sampled keyframes)`,
    ``,
    `WHAT HAPPENED:`,
    `${caseData.report.summary}`,
    ``,
    timelinePreview ? `KEY TIMELINE:\n${timelinePreview}\n` : '',
    `HINDSIGHT MEMORY:`,
    caseData.hindsightMatches.length > 0
      ? `  Matched ${caseData.hindsightMatches.length} prior case(s) (top match: ${caseData.hindsightMatches[0].caseId}, ${Math.round(caseData.hindsightMatches[0].similarity * 100)}% similarity).`
      : `  No matching prior incidents in memory.`,
    ``,
    `EVIDENCE CLIP SNAPSHOT:`,
    `  3x3 chronological keyframe storyboard (${caseData.timestamps[0] || '00:00'}–${caseData.timestamps[caseData.timestamps.length - 1] || '00:00'}) attached / available inside the workbench.`,
    ``,
    `OPEN FULL EVIDENCE WORKBENCH REPORT:`,
    `${workbenchUrl}`,
    ``,
    `Generated automatically by Agent 7 (Alert & Response Agent) coordinated by Agent 5 (Orchestrator Agent).`,
  ]
    .filter((line) => line !== undefined)
    .join('\n');

  return {
    recipientEmail,
    subject,
    bodyText,
    workbenchUrl,
    sent: false,
    deliveryMode: 'mailto-ready',
    statusMessage: 'Alert message and Evidence Workbench link generated.',
    dispatchedAt: new Date().toISOString(),
  };
};

export const dispatchEmailAlert = async (
  evidenceCase: StoredEvidenceCase,
  recipientEmail: string
): Promise<{ sent: boolean; configured: boolean; message: string }> => {
  const email = recipientEmail.trim();
  if (!email) {
    return { sent: false, configured: false, message: 'Enter a recipient email address to send the alert.' };
  }

  saveRecipientEmail(email);
  const alert = evidenceCase.alert || buildAlertPayload(evidenceCase, email);

  try {
    const resp = await fetch('/api/send-alert', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        to: email,
        subject: alert.subject,
        text: alert.bodyText,
        workbenchUrl: alert.workbenchUrl,
        caseId: evidenceCase.id,
        priorityLevel: evidenceCase.priority.level,
        storyboardBase64: evidenceCase.storyboardBase64 || undefined,
      }),
    });

    const data = await resp.json().catch(() => ({}));
    if (resp.ok && data.sent) {
      const updatedCase: StoredEvidenceCase = {
        ...evidenceCase,
        alert: {
          ...alert,
          recipientEmail: email,
          sent: true,
          deliveryMode: 'email-api',
          statusMessage: `Email alert sent successfully to ${email} with Evidence Workbench link.`,
          dispatchedAt: new Date().toISOString(),
        },
      };
      saveIncidentCase(updatedCase);
      return {
        sent: true,
        configured: true,
        message: `Email alert sent to ${email} with Evidence Workbench link & clip snapshot.`,
      };
    }

    const msg =
      data?.reason ||
      data?.error ||
      `Could not send email automatically (${resp.status}). Use "Open in Mail App" or "Copy Alert".`;

    saveIncidentCase({
      ...evidenceCase,
      alert: {
        ...alert,
        recipientEmail: email,
        sent: false,
        deliveryMode: 'mailto-ready',
        statusMessage: msg,
        dispatchedAt: new Date().toISOString(),
      },
    });
    return { sent: false, configured: Boolean(data?.configured), message: msg };
  } catch (err: any) {
    return {
      sent: false,
      configured: false,
      message: err?.message || 'Network error while dispatching email alert.',
    };
  }
};

export interface PipelineCallbacks {
  onAgentsUpdate: (agents: AgentState[]) => void;
  onStatusUpdate: (status: string) => void;
}

export const runMultiAgentPipeline = async (
  file: File,
  recipientEmail: string,
  callbacks: PipelineCallbacks,
  cameraMeta?: { id: string; name: string }
): Promise<StoredEvidenceCase> => {
  let agents = createInitialAgents();
  const caseId = generateCaseId();
  const pastHistory = loadIncidentMemory();

  const updateAgent = (id: AgentId, patch: Partial<AgentState>) => {
    agents = agents.map((a) => (a.id === id ? { ...a, ...patch } : a));
    callbacks.onAgentsUpdate(agents);
  };

  // Agent 5: Orchestrator starts coordination
  updateAgent('orchestrator', {
    status: 'running',
    startedAt: Date.now(),
    summary: `Initialized case ${caseId}. Dispatching video "${file.name}" through all 7 agents.`,
    details: [
      `File: ${file.name} (${(file.size / (1024 * 1024)).toFixed(2)} MB)`,
      `Loaded ${pastHistory.length} prior case(s) for Hindsight Memory.`,
    ],
  });
  callbacks.onStatusUpdate('Agent 5 (Orchestrator): Coordinating 7-agent workflow...');
  await sleep(250);

  // Agent 1: Camera / Video Monitoring Agent
  updateAgent('monitoring', {
    status: 'running',
    startedAt: Date.now(),
    summary: 'Extracting 8 HD keyframes across 2 chronological storyboards...',
  });
  callbacks.onStatusUpdate('Agent 1 (Monitoring): Extracting video keyframes...');

  let storyboardBase64 = '';
  let timestamps: string[] = [];
  let duration = 0;
  let width = 0;
  let height = 0;
  let report: InvestigationReport;

  try {
    const sb = await buildVideoStoryboard(file, (done, total) => {
      callbacks.onStatusUpdate(`Agent 1 (Monitoring): Scanning frame ${done}/${total}...`);
    });
    storyboardBase64 = sb.storyboardBase64;
    timestamps = sb.timestamps;
    duration = sb.duration;
    width = sb.width;
    height = sb.height;

    updateAgent('monitoring', {
      summary: `Captured ${timestamps.length} keyframes (${timestamps[0]}–${timestamps[timestamps.length - 1]}). Scanning with Groq Vision AI...`,
    });
    callbacks.onStatusUpdate('Agent 1 (Monitoring): Detecting suspicious activity via Groq Vision...');

    report = await analyzeVideoStoryboard({
      storyboardBase64,
      sheets: sb.sheets,
      timestamps,
      duration,
      width,
      height,
      fileSizeMB: file.size / (1024 * 1024),
    });

    updateAgent('monitoring', {
      status: 'complete',
      completedAt: Date.now(),
      summary: `Scanned ${timestamps.length} frames (${width}×${height}). Suspicion signal: ${Math.round(report.scores.suspicion * 100)}%.`,
      details: [
        `Timeline span: ${timestamps[0]} to ${timestamps[timestamps.length - 1]}`,
        `Observations captured: ${report.observations.length}`,
      ],
    });
  } catch (err: any) {
    updateAgent('monitoring', {
      status: 'error',
      completedAt: Date.now(),
      summary: err?.message || 'Failed to monitor video.',
    });
    updateAgent('orchestrator', {
      status: 'error',
      completedAt: Date.now(),
      summary: `Pipeline halted at Agent 1 (Monitoring): ${err?.message || 'Unknown error'}`,
    });
    throw err;
  }

  // Agent 2: Incident Classification Agent
  updateAgent('classification', {
    status: 'running',
    startedAt: Date.now(),
    summary: 'Classifying incident category and severity...',
  });
  callbacks.onStatusUpdate('Agent 2 (Classification): Classifying incident type...');
  await sleep(220);

  updateAgent('classification', {
    status: 'complete',
    completedAt: Date.now(),
    summary: `Classified as "${report.caseType}" — Risk: ${report.scores.riskLevel} (${Math.round(report.scores.confidence * 100)}% confidence).`,
    details: [
      `Case Type: ${report.caseType}`,
      `Risk Level: ${report.scores.riskLevel}`,
      `Suspicion Index: ${Math.round(report.scores.suspicion * 100)}%`,
    ],
  });

  // Agent 3: Investigation Agent
  updateAgent('investigation', {
    status: 'running',
    startedAt: Date.now(),
    summary: 'Compiling timeline, suspects, witnesses, and narrative...',
  });
  callbacks.onStatusUpdate('Agent 3 (Investigation): Compiling forensic evidence report...');
  await sleep(220);

  const entityTotal =
    report.entities.suspects.length +
    report.entities.victims.length +
    report.entities.witnesses.length;
  updateAgent('investigation', {
    status: 'complete',
    completedAt: Date.now(),
    summary: `Compiled ${report.timeline.length} timeline events, ${entityTotal} entities, and ${report.dynamicQA.length} Q&A briefs.`,
    details: [
      `Suspects: ${report.entities.suspects.length}, Victims: ${report.entities.victims.length}, Witnesses: ${report.entities.witnesses.length}`,
      `Official narrative & forensic conclusion finalized.`,
    ],
  });

  // Agent 4: Hindsight Memory Agent
  updateAgent('hindsight', {
    status: 'running',
    startedAt: Date.now(),
    summary: `Comparing against ${pastHistory.length} previous incident(s)...`,
  });
  callbacks.onStatusUpdate('Agent 4 (Hindsight Memory): Correlating past incidents...');
  await sleep(220);

  const hindsightMatches = findHindsightMatches(report, pastHistory);
  updateAgent('hindsight', {
    status: 'complete',
    completedAt: Date.now(),
    summary:
      hindsightMatches.length > 0
        ? `Matched ${hindsightMatches.length} similar past incident(s) (top: ${Math.round(hindsightMatches[0].similarity * 100)}% match).`
        : `No prior matching incidents found. Stored baseline case in memory.`,
    details:
      hindsightMatches.length > 0
        ? hindsightMatches.map(
            (m) => `${m.caseId} (${m.caseType}, ${Math.round(m.similarity * 100)}% match)`
          )
        : [`Memory bank now contains ${pastHistory.length + 1} incident(s).`],
  });

  // Agent 6: Prioritisation Agent
  updateAgent('prioritisation', {
    status: 'running',
    startedAt: Date.now(),
    summary: 'Calculating response priority tier and SLA...',
  });
  callbacks.onStatusUpdate('Agent 6 (Prioritisation): Determining response priority...');
  await sleep(200);

  const priority = computePriority(report, hindsightMatches);
  updateAgent('prioritisation', {
    status: 'complete',
    completedAt: Date.now(),
    summary: `${priority.level} (${priority.score}/100) — SLA: ${priority.sla}.`,
    details: priority.reasons,
  });

  // Agent 7: Alert & Response Agent
  updateAgent('alert', {
    status: 'running',
    startedAt: Date.now(),
    summary: 'Building Evidence Workbench link and preparing alert email...',
  });
  callbacks.onStatusUpdate('Agent 7 (Alert & Response): Creating Evidence Workbench & alert...');

  const draftCase: Omit<StoredEvidenceCase, 'alert'> = {
    id: caseId,
    createdAt: new Date().toISOString(),
    cameraId: cameraMeta?.id,
    cameraName: cameraMeta?.name,
    fileName: file.name,
    fileSizeMB: file.size / (1024 * 1024),
    durationSec: duration,
    timestamps,
    storyboardBase64,
    report,
    agents,
    hindsightMatches,
    priority,
    customQA: [],
  };

  const alertPayload = buildAlertPayload(draftCase, recipientEmail.trim());
  let fullCase: StoredEvidenceCase = {
    ...draftCase,
    alert: alertPayload,
  };

  // Attempt automated email send if a recipient email was already provided
  if (recipientEmail.trim()) {
    const dispatchRes = await dispatchEmailAlert(fullCase, recipientEmail.trim());
    fullCase = {
      ...fullCase,
      alert: {
        ...alertPayload,
        sent: dispatchRes.sent,
        deliveryMode: dispatchRes.sent ? 'email-api' : 'mailto-ready',
        statusMessage: dispatchRes.message,
      },
    };
  }

  updateAgent('alert', {
    status: 'complete',
    completedAt: Date.now(),
    summary: fullCase.alert?.sent
      ? `Alert email sent to ${recipientEmail.trim()} with Evidence Workbench link.`
      : `Evidence Workbench ready at /workbench/${caseId}. Alert email composed & ready to send.`,
    details: [
      `Workbench URL: ${alertPayload.workbenchUrl}`,
      fullCase.alert?.sent
        ? `Email delivered via /api/send-alert.`
        : `Enter email below to dispatch via API, mail app, or copy link.`,
    ],
  });

  // Agent 5: Orchestrator completes coordination
  updateAgent('orchestrator', {
    status: 'complete',
    completedAt: Date.now(),
    summary: `All 7 agents completed Case ${caseId} — Priority: ${priority.level}.`,
    details: [
      `Case stored in Hindsight Memory & Evidence Workbench.`,
      `Ready for officer review and response dispatch.`,
    ],
  });

  fullCase = { ...fullCase, agents };
  saveIncidentCase(fullCase);
  callbacks.onStatusUpdate(`All 7 agents completed — Case ${caseId} ready.`);

  return fullCase;
};
