import { GoogleGenAI, Modality } from "@google/genai";

const GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions";
const GROQ_VISION_MODEL = "qwen/qwen3.8-27b"; // Supports up to 3 images per request
const GROQ_TEXT_MODELS = ["openai/gpt-oss-120b", "openai/gpt-oss-20b"];
const GROQ_MAX_IMAGES_PER_REQUEST = 3;

const PRIMARY_MODELS = [
  "gemini-3.5-flash",
  "gemini-3.6-flash",
  "gemini-3.5-flash-lite",
  "gemini-3.8-flash"
];

const TTS_MODELS = [
  "gemini-3.8-flash-tts",
  "gemini-3.8-flash-lite-tts",
  "gemini-3.1-flash-tts-preview"
];

async function callGroqChat(
  apiKey: string,
  model: string,
  messages: any[],
  options: { json?: boolean; temperature?: number; maxTokens?: number; reasoningEffort?: 'low' | 'medium' | 'high' } = {}
) {
  const body: any = {
    model,
    messages,
    temperature: options.temperature ?? 0.2,
    max_completion_tokens: options.maxTokens ?? 2048,
  };
  if (options.json) {
    body.response_format = { type: "json_object" };
  }
  if (options.reasoningEffort) {
    body.reasoning_effort = options.reasoningEffort;
  }

  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await fetch(GROQ_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });

    if (res.ok) {
      const data = await res.json();
      return data?.choices?.[0]?.message?.content || "";
    }

    const errText = await res.text().catch(() => "");
    let errMsg = `Groq API error (${res.status})`;
    try {
      const parsed = JSON.parse(errText);
      if (parsed?.error?.message) errMsg = parsed.error.message;
    } catch {
      if (errText) errMsg = errText;
    }

    // Automatically wait & retry once on 429 rate-limit responses if short wait
    if (res.status === 429 && attempt === 0) {
      const retryHeader = Number(res.headers.get("retry-after"));
      const match = errMsg.match(/try again in ([\d.]+)s/i);
      const waitSec = Number.isFinite(retryHeader) && retryHeader > 0
        ? retryHeader
        : match
          ? Number(match[1])
          : 5;
      if (waitSec > 0 && waitSec <= 15) {
        await new Promise((r) => setTimeout(r, Math.ceil((waitSec + 0.5) * 1000)));
        continue;
      }
    }

    const err: any = new Error(errMsg);
    err.status = res.status;
    throw err;
  }

  throw new Error("Groq API retry exhausted.");
}

async function callGroqTextWithFallback(
  apiKey: string,
  messages: any[],
  options: { json?: boolean; temperature?: number; maxTokens?: number; reasoningEffort?: 'low' | 'medium' | 'high' } = {}
) {
  let lastErr: any;
  for (const model of GROQ_TEXT_MODELS) {
    try {
      return await callGroqChat(apiKey, model, messages, options);
    } catch (err: any) {
      lastErr = err;
      console.warn(`Groq model ${model} failed (${err?.message}), trying fallback...`);
    }
  }
  throw lastErr;
}

async function analyzeFramesWithGroq(
  apiKey: string,
  frames: { timestamp: string; data: string; isStoryboard?: boolean; timestamps?: string[] }[],
  prompt: string
) {
  // Stage 1: Analyze storyboard contact sheet(s) or chronological batches (max 3 images/call)
  const batchSummaries: string[] = [];
  for (let i = 0; i < frames.length; i += GROQ_MAX_IMAGES_PER_REQUEST) {
    const batch = frames.slice(i, i + GROQ_MAX_IMAGES_PER_REQUEST);
    const hasStoryboard = batch.some((f) => f.isStoryboard);

    const content: any[] = [];
    if (hasStoryboard) {
      const tsOrder = batch
        .flatMap((f, sheetIdx) => {
          const offset = sheetIdx * 4;
          return Array.isArray(f.timestamps)
            ? f.timestamps.map((t, idx) => `#${offset + idx + 1} [${t}]`)
            : [f.timestamp];
        })
        .join(", ");
      content.push({
        type: "text",
        text: `Expert CCTV & forensic video analyst task: Examine ALL ${batch.length} attached 2x2 chronological storyboard sheet(s) covering frames ${tsOrder} (each sheet reads top-left -> top-right -> bottom-left -> bottom-right).
For each frame, report strictly what is visible:
1. Scene setting, camera angle, lighting, and visual clarity.
2. People (clothing, posture, hands, carrying items), vehicles (type/color/damage), bags, weapons, fire/smoke, or notable objects.
3. Actions: stealing/snatching/taking unattended items/breaking in (Theft), collisions/crashes/fallen bikes/pedestrians struck/debris (Accident), fighting/punching/kicking/weapon threats (Violence), chasing/cornering/intimidation (Harassment), fire/smoke/hazard (Fire / Hazard), loitering/peering/tampering/fleeing (Suspicious Activity).
Then write a "FINAL INCIDENT VERDICT" comparing the earliest to the latest frame and clearly naming the exact incident type if ANY anomaly occurred. Never miss theft, snatching, collisions, damage, fights, or hazards.`,
      });
      for (const frame of batch) {
        content.push({
          type: "image_url",
          image_url: { url: `data:image/jpeg;base64,${frame.data}` },
        });
      }
    } else {
      const tsList = batch.map((f) => f.timestamp).join(", ");
      content.push({
        type: "text",
        text: `Forensic analyst task: Examine keyframes at ${tsList}. For each timestamp, objectively describe setting, people/vehicles/objects, actions, text, and any suspicious activity.`,
      });
      for (const frame of batch) {
        content.push({ type: "text", text: `Frame [${frame.timestamp}]:` });
        content.push({
          type: "image_url",
          image_url: { url: `data:image/jpeg;base64,${frame.data}` },
        });
      }
    }

    const obs = await callGroqChat(
      apiKey,
      GROQ_VISION_MODEL,
      [{ role: "user", content }],
      { temperature: 0.15, maxTokens: 1800 }
    );
    batchSummaries.push(obs);
  }

  // Stage 2: Synthesize all visual observations into the strict forensic JSON schema
  const synthesisPrompt = `${prompt}

Below are the chronological forensic frame-by-frame observations extracted from the evidence video:

${batchSummaries.join("\n\n")}

Synthesize ALL observations above into a single valid JSON object matching the exact requested schema. Ensure:
- "caseType" is one of: "Accident" | "Theft" | "Violence" | "Harassment" | "Fire / Hazard" | "Suspicious Activity" | "Normal"
- Do NOT classify collisions, damage, fights, theft, fire, or threatening behavior as "Normal"
- "timeline" uses the exact MM:SS timestamps observed
- "scores.riskLevel" is one of: "LOW" | "MEDIUM" | "HIGH"
- "scores.suspicion" and "scores.confidence" are numbers between 0.0 and 1.0
- Return ONLY the JSON object, with no markdown fences or extra commentary.`;

  const jsonText = await callGroqTextWithFallback(
    apiKey,
    [
      {
        role: "system",
        content: "You are Response Innovator, an objective AI forensic investigation engine. Classify incidents accurately from observed visual evidence and respond strictly with valid JSON matching the user's schema.",
      },
      { role: "user", content: synthesisPrompt },
    ],
    { json: true, temperature: 0.15, maxTokens: 3500, reasoningEffort: "low" }
  );

  const raw = safeParseJSON(jsonText);

  const normalizeStringArray = (v: any): string[] =>
    Array.isArray(v)
      ? v.map((item) => (typeof item === "string" ? item : JSON.stringify(item)))
      : v && typeof v === "object"
        ? Object.entries(v).map(([k, val]) => `${k}: ${typeof val === "string" ? val : JSON.stringify(val)}`)
        : typeof v === "string" && v.trim()
          ? [v]
          : [];

  const timeline = Array.isArray(raw?.timeline)
    ? raw.timeline.map((item: any) =>
        typeof item === "string"
          ? { time: item, event: "Frame captured", confidence: 0.5 }
          : {
              time: String(item?.time || "00:00"),
              event: String(item?.event || item?.description || ""),
              confidence: Number.isFinite(Number(item?.confidence)) ? Number(item.confidence) : 0.7,
            }
      )
    : [];

  const entities = {
    suspects: normalizeStringArray(raw?.entities?.suspects),
    victims: normalizeStringArray(raw?.entities?.victims),
    witnesses: normalizeStringArray(raw?.entities?.witnesses),
  };

  const dynamicQA = Array.isArray(raw?.dynamicQA)
    ? raw.dynamicQA.map((qa: any) => ({
        question: String(qa?.question || ""),
        answer: String(qa?.answer || ""),
      }))
    : [];

  const riskRaw = String(raw?.scores?.riskLevel || "LOW").toUpperCase();
  const riskLevel = riskRaw === "HIGH" || riskRaw === "MEDIUM" ? riskRaw : "LOW";

  return {
    caseType: String(raw?.caseType || "Normal"),
    summary: String(raw?.summary || ""),
    timeline,
    entities,
    observations: normalizeStringArray(raw?.observations),
    dynamicQA,
    factStory: String(raw?.factStory || ""),
    conclusion: String(raw?.conclusion || ""),
    scores: {
      suspicion: Math.max(0, Math.min(1, Number(raw?.scores?.suspicion ?? 0))),
      riskLevel,
      confidence: Math.max(0, Math.min(1, Number(raw?.scores?.confidence ?? 0.8))),
    },
  };
}

async function generateWithFallback(ai: GoogleGenAI | null, config: any, models = PRIMARY_MODELS) {
  if (!ai) {
    throw new Error('GEMINI_API_KEY is not configured for this action.');
  }
  let lastErr: any;
  for (const model of models) {
    try {
      return await ai.models.generateContent({
        ...config,
        model,
      });
    } catch (err: any) {
      lastErr = err;
      const errMsg = String(err?.message || '');
      const isOverloaded = err?.status === 503 || err?.code === 503 || errMsg.includes('503') || errMsg.includes('high demand') || errMsg.includes('UNAVAILABLE') || errMsg.includes('RESOURCE_EXHAUSTED');
      if (isOverloaded) {
        console.warn(`Model ${model} experiencing high demand, falling back to next available model...`);
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

const safeParseJSON = (text: string | null | undefined) => {
  if (!text) return {};
  const cleaned = text.replace(/```json\n?/gi, '').replace(/```\n?/g, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1));
      } catch {}
    }
    console.error("Failed to parse JSON response from AI:", text);
    throw new Error("Invalid JSON format received from AI.");
  }
};

export default async function handler(req: any, res: any) {
  // Enable CORS
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version'
  );

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const groqApiKey = process.env.GROQ_API_KEY;
  const hasGroqKey = Boolean(groqApiKey && groqApiKey !== 'MY_GROQ_API_KEY');
  const geminiApiKey = process.env.GEMINI_API_KEY;
  const hasGeminiKey = Boolean(geminiApiKey && geminiApiKey !== 'MY_GEMINI_API_KEY');

  if (!hasGroqKey && !hasGeminiKey) {
    return res.status(401).json({
      error: 'Neither GROQ_API_KEY nor GEMINI_API_KEY is configured. Please add GROQ_API_KEY in your .env file or Vercel Project Settings.'
    });
  }

  const { action, payload } = req.body || {};
  if (!action) {
    return res.status(400).json({ error: 'Missing action parameter in request body' });
  }

  const ai = hasGeminiKey ? new GoogleGenAI({ apiKey: geminiApiKey! }) : null;

  try {
    switch (action) {
      case 'analyzeVideo': {
        if (!ai) {
          return res.status(400).json({ error: 'Raw inline video requires GEMINI_API_KEY. Use keyframe analysis for Groq.' });
        }
        const { videoBase64, mimeType, prompt } = payload;
        const response = await generateWithFallback(ai, {
          contents: [
            {
              parts: [
                { text: prompt },
                {
                  inlineData: {
                    mimeType,
                    data: videoBase64,
                  },
                },
              ],
            },
          ],
          config: {
            responseMimeType: "application/json",
          },
        });
        const parsed = safeParseJSON(response.text);
        return res.status(200).json(parsed);
      }

      case 'analyzeVideoFrames': {
        const { frames, prompt } = payload;
        if (!Array.isArray(frames) || frames.length === 0) {
          return res.status(400).json({ error: 'No video frames provided for analysis.' });
        }

        if (hasGroqKey) {
          const parsed = await analyzeFramesWithGroq(groqApiKey!, frames, prompt);
          return res.status(200).json(parsed);
        }

        if (!ai) {
          return res.status(401).json({ error: 'No AI provider key configured.' });
        }

        const parts: any[] = [{ text: prompt }];
        for (const frame of frames) {
          parts.push({ text: `Frame at timestamp ${frame.timestamp}:` });
          parts.push({
            inlineData: {
              mimeType: 'image/jpeg',
              data: frame.data,
            },
          });
        }

        const response = await generateWithFallback(ai, {
          contents: [{ parts }],
          config: {
            responseMimeType: "application/json",
          },
        });
        const parsed = safeParseJSON(response.text);
        return res.status(200).json(parsed);
      }

      case 'askEvidenceQuestion': {
        const { report, question } = payload;
        const prompt = `
          You are Response Innovator, a highly professional AI Forensics Assistant.
          You have analyzed some video evidence and generated the following official forensic report:
          ${JSON.stringify(report, null, 2)}
          
          The investigating officer has asked the following exact question regarding this evidence:
          "${question}"
          
          Answer the question strictly based on the extracted evidence data above. Maintain a highly professional, objective, and analytical tone suitable for law enforcement officials.
          If the answer is not present in the evidence data, state clearly that the current evidence does not contain this information and refrain from guessing or hallucinating.
        `;

        if (hasGroqKey) {
          const answer = await callGroqTextWithFallback(
            groqApiKey!,
            [{ role: 'user', content: prompt }],
            { temperature: 0.2, maxTokens: 1024 }
          );
          return res.status(200).json({ answer });
        }

        if (!ai) {
          return res.status(401).json({ error: 'No AI provider key configured.' });
        }

        const response = await generateWithFallback(ai, {
          contents: [{ parts: [{ text: prompt }] }]
        });

        return res.status(200).json({ answer: response.text });
      }

      case 'extractIdDetails': {
        const { imageBase64, mimeType, prompt } = payload;
        const response = await generateWithFallback(ai, {
          contents: [
            {
              parts: [
                { text: prompt },
                {
                  inlineData: {
                    mimeType,
                    data: imageBase64,
                  },
                },
              ],
            },
          ],
          config: {
            responseMimeType: "application/json",
          },
        });
        const parsed = safeParseJSON(response.text);
        return res.status(200).json(parsed);
      }

      case 'analyzeLiveFrame': {
        const { imageBase64, prompt } = payload;
        const response = await generateWithFallback(ai, {
          contents: [
            {
              parts: [
                { text: prompt },
                {
                  inlineData: {
                    mimeType: "image/jpeg",
                    data: imageBase64,
                  },
                },
              ],
            },
          ],
          config: {
            responseMimeType: "application/json",
          },
        });
        const parsed = safeParseJSON(response.text);
        return res.status(200).json(parsed);
      }

      case 'analyzeCrowd': {
        const { imageBase64, prompt } = payload;
        const response = await generateWithFallback(ai, {
          contents: [
            {
              parts: [
                { text: prompt },
                {
                  inlineData: {
                    mimeType: "image/jpeg",
                    data: imageBase64,
                  },
                },
              ],
            },
          ],
          config: {
            responseMimeType: "application/json",
          },
        });
        const parsed = safeParseJSON(response.text);
        return res.status(200).json(parsed);
      }

      case 'generateSpeech': {
        const { text, voice } = payload;
        const voiceMap: Record<string, string> = {
          'Male': 'Fenrir',
          'Female': 'Kore',
          'Child': 'Puck'
        };

        const response = await generateWithFallback(ai, {
          contents: [{ parts: [{ text }] }],
          config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: voiceMap[voice] || 'Kore' },
              },
            },
          },
        }, TTS_MODELS);

        const audioData = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
        return res.status(200).json({ audioData });
      }

      case 'processComplaintTurn': {
        const { history, currentData, language, userAudioBase64, systemInstruction } = payload;
        const parts: any[] = [{ text: systemInstruction }];

        if (Array.isArray(history)) {
          history.forEach((h: any) => {
            parts.push({ text: `${h.role === 'user' ? 'User' : 'Assistant'}: ${h.text}` });
          });
        }

        if (userAudioBase64) {
          parts.push({
            inlineData: {
              mimeType: "audio/webm",
              data: userAudioBase64
            }
          });
          parts.push({ text: "The user just spoke the above audio. Transcribe it and extract information." });
        }

        const response = await generateWithFallback(ai, {
          contents: [{ parts }],
          config: {
            responseMimeType: "application/json",
          },
        });

        const parsed = safeParseJSON(response.text);
        return res.status(200).json(parsed);
      }

      default:
        return res.status(400).json({ error: `Unsupported AI action: ${action}` });
    }
  } catch (err: any) {
    console.error(`Vercel Serverless Gemini API error (${action}):`, err);
    let message = err?.message || 'Gemini API Execution Error';
    try {
      const parsed = typeof message === 'string' && message.startsWith('{') ? JSON.parse(message) : null;
      if (parsed?.error?.message) {
        message = parsed.error.message;
      }
    } catch {}
    if (message.includes('high demand') || message.includes('UNAVAILABLE') || message.includes('503')) {
      message = 'Google AI is currently experiencing high demand. Please try again in a few moments.';
    }
    return res.status(500).json({ error: message });
  }
}
