// CLEARPATH - _shared/bullets.ts   (Stage 3, clean rebuild against PIPELINE_CONTRACT)
// Confirmed suggestion -> 3 grounded bullet options. mode + facts split + validation
// are deterministic; the LLM only writes the bullets. One fixed shape, one parse,
// ONE validator pass (drop-and-keep), no retry, no judge.

import { callLLM } from './llm.ts'
import type { EvidenceSource } from './suggest.ts'

export type BulletResult = {
  bullets:        string[]
  originalBullet: string
  hardFacts:      string[]
  safeInferences: string[]
  jobTitle:       string
  company:        string
  mode:           'replace' | 'add'
  sourceId:       string
  sourceLabel:    string
}

// A line has a "real metric" if it carries a number, %, or duration. Used both for
// the hardFacts/safeInferences split and for number-provenance validation.
const METRIC = /\d/
function hasMetric(line: string): boolean { return METRIC.test(line) }

// All numbers appearing in the anchor evidence. A generated bullet may only contain
// numbers drawn from here (provenance: no invented figures).
function evidenceNumbers(items: string[]): Set<string> {
  const nums = new Set<string>()
  for (const line of items) for (const m of line.matchAll(/\d+(?:[.,]\d+)?/g)) nums.add(m[0].replace(/,/g, ''))
  return nums
}

function hasForeignNumber(bullet: string, allowed: Set<string>): boolean {
  for (const m of bullet.matchAll(/\d+(?:[.,]\d+)?/g)) {
    if (!allowed.has(m[0].replace(/,/g, ''))) return true
  }
  return false
}

const DASH        = /[\u2013\u2014]/
const PLACEHOLDER = /(XXX|X%|\[\s*\]|\bN\+|\bTODO\b)/i

const SYSTEM = `You rewrite one CV bullet for a UK candidate, grounded strictly in
their real evidence. You never invent numbers, tools, employers, or outcomes. Any
figure you use must already appear in the evidence provided.

Return ONLY this JSON, no code fences, no extra keys:
{ "originalBullet": "the single existing line you are improving, verbatim, or empty string if adding new",
  "bullets": ["rewrite one", "rewrite two", "rewrite three"] }

Each rewrite: 28 to 45 words, active voice, mirrors the job's language where honest,
British English, no em dashes, no invented figures.`

export async function runBullets(
  gapRequirement: string,
  suggestionText: string,
  anchor: EvidenceSource,
  jobDescription: string,
  excludedBullets: string[],
): Promise<BulletResult> {
  const mode: 'replace' | 'add' = anchor.sourceType === 'work' ? 'replace' : 'add'
  const allowedNums = evidenceNumbers(anchor.items)

  const excludeNote = excludedBullets.length
    ? `\n\nDo NOT reproduce any of these already-used lines:\n${excludedBullets.map((b) => `- ${b}`).join('\n')}`
    : ''

  const user = `GAP: ${gapRequirement}
SUGGESTION THE CANDIDATE CONFIRMED: ${suggestionText}
JOB (excerpt): ${jobDescription.slice(0, 1500)}

REAL EVIDENCE (${anchor.sourceLabel}):
${anchor.items.join('\n')}

Mode: ${mode === 'replace' ? 'improve ONE existing line above' : 'add a NEW line based on the evidence'}.${excludeNote}`

  const raw = await callLLM(SYSTEM, user, { maxTokens: 900, temperature: 0.5, label: 'bullets' })

  const start = raw.indexOf('{')
  const end   = raw.lastIndexOf('}')
  const parsed = JSON.parse(raw.slice(start, end + 1)) as { originalBullet?: string; bullets?: string[] }

  const originalBullet = mode === 'replace' ? (parsed.originalBullet ?? '').trim() : ''
  const candidate = Array.isArray(parsed.bullets) ? parsed.bullets : []

  // Single validator pass: drop offenders, keep the rest. No retry.
  const bullets = candidate
    .map((b) => (typeof b === 'string' ? b.trim() : ''))
    .filter((b) => b.length > 0)
    .filter((b) => !DASH.test(b))
    .filter((b) => !PLACEHOLDER.test(b))
    .filter((b) => !hasForeignNumber(b, allowedNums))

  if (bullets.length < 2) throw new Error('bullets: fewer than two valid rewrites produced')

  // Deterministic facts split from the anchor evidence (honest, no invention).
  const hardFacts      = anchor.items.filter(hasMetric)
  const safeInferences = anchor.items.filter((l) => !hasMetric(l))

  // jobTitle/company from a work source label "Title @ Company"; empty for misc.
  let jobTitle = '', company = ''
  if (anchor.sourceType === 'work' && anchor.sourceLabel.includes(' @ ')) {
    const [t, c] = anchor.sourceLabel.split(' @ ')
    jobTitle = (t ?? '').trim()
    company  = (c ?? '').trim()
  }

  return { bullets, originalBullet, hardFacts, safeInferences, jobTitle, company,
    mode, sourceId: anchor.sourceId, sourceLabel: anchor.sourceLabel }
}
