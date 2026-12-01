// CLEARPATH - _shared/suggest.ts   (Stage 2, clean rebuild against PIPELINE_CONTRACT)
// Gap -> 4 grounded "You may have..." suggestions. The LLM proposes text tied to a
// real sourceId (both given to it); deterministic code sets risk. One fixed output
// shape, one parse. No debug fields, no field-name fallbacks, no retry.

import { callLLM } from './llm.ts'
import { overlapRatio } from './scoring.ts'

export type EvidenceSource = {
  sourceId:    string
  sourceType:  'work' | 'misc'
  sourceLabel: string
  items:       string[]
}

export type Suggestion = {
  id:                    string
  text:                  string
  sourceType:            'work' | 'misc'
  sourceId:              string
  sourceLabel:           string
  riskLevel:             'low' | 'medium' | 'high'
  needsUserConfirmation: boolean
}

function stableHash(input: string): string {
  let h = 0
  for (let i = 0; i < input.length; i++) h = (h * 31 + input.charCodeAt(i)) | 0
  return Math.abs(h).toString(36)
}

function evidenceBlock(sources: EvidenceSource[]): string {
  return sources.map((s) =>
    `[${s.sourceId}] ${s.sourceType === 'misc' ? 'PROJECT / ACADEMIC' : 'WORK'} - ${s.sourceLabel}\n${s.items.map((t) => t.slice(0, 400)).join(' | ')}`
  ).join('\n\n')
}

const SYSTEM = `You are a warm, honest UK career coach. You are given the candidate's
REAL evidence sources, each tagged [sourceId]. The candidate is missing one job
requirement. Suggest how their real experience might already speak to it. You
HIGHLIGHT true experience; you never invent employers, tools, certifications, or numbers.

Return ONLY a JSON array of EXACTLY 4 objects, each with EXACTLY these two fields:
[{ "text": "You may have ...", "sourceId": "<one id copied verbatim from the sources>" }]

Each text: one sentence, 30 to 55 words, grounded in that one source, naming the
concrete activity so the candidate recognises it. British English. No em dashes.
No code fences, no extra keys, no prose outside the array.`

export async function runSuggestions(
  gapRequirement: string,
  jobDescription: string,
  sources: EvidenceSource[],
): Promise<Suggestion[]> {
  if (!sources.length) return []

  const user = `TARGET GAP: ${gapRequirement}

JOB (excerpt): ${jobDescription.slice(0, 2000)}

CANDIDATE EVIDENCE SOURCES:
${evidenceBlock(sources)}

Return 4 suggestions as specified. Copy each sourceId verbatim from the list above.`

  const raw = await callLLM(SYSTEM, user, { maxTokens: 1200, temperature: 0.4, label: 'suggest' })

  const start = raw.indexOf('[')
  const end   = raw.lastIndexOf(']')
  const parsed = JSON.parse(raw.slice(start, end + 1)) as Array<{ text: string; sourceId: string }>

  const byId = new Map(sources.map((s) => [s.sourceId, s]))

  return parsed.slice(0, 4).map((item) => {
    const text = item.text.trim()
    const src  = byId.get(item.sourceId) ?? sources[0]   // snap to first on unknown id
    const risk = overlapRatio(gapRequirement, src.items.join(' '))
    const riskLevel: Suggestion['riskLevel'] = risk >= 0.5 ? 'low' : risk >= 0.2 ? 'medium' : 'high'
    return {
      id:                    `sug_${stableHash(src.sourceId + gapRequirement + text)}`,
      text,
      sourceType:            src.sourceType,
      sourceId:              src.sourceId,
      sourceLabel:           src.sourceLabel,
      riskLevel,
      needsUserConfirmation: riskLevel !== 'low',
    }
  })
}
