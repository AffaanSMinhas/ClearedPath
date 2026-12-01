// CLEARPATH - _shared/scoring.ts
// Deterministic match scoring. NO LLM in this file. Pure functions only.

export type ExtractedJD = {
  requiredSkills: string[]
  niceToHave:     string[]
  yearsRequired:  number | null
  education:      string | null
  seniority:      string | null
  company:        string | null
  jobTitle:       string | null
  location:       string | null
}

export type ExtractedCV = {
  skills:          string[]
  yearsExperience: number | null
  education:       string | null
  hasSummary:      boolean
  hasSkills:       boolean
  hasExperience:   boolean
  hasEducation:    boolean
  bulletCount:     number
  quantifiedBullets: number
}

export type ScoreBreakdown = {
  overallScore:       number
  requiredCoverage:   number
  niceToHaveCoverage: number
  quantificationRate: number
  sectionCompleteness:number
  keywordDistribution:number
  matchedRequired:    string[]
  missingRequired:    string[]
  matchedNiceToHave:  string[]
  missingNiceToHave:  string[]
}

// Exported so other stages (e.g. suggestion risk-scoring) reuse the exact same
// normalisation the match stage uses. One definition, no drift.
export function normSkill(s: string): string {
  return s.toLowerCase().replace(/[.,/#!$%^&*;:{}=\-_`~()]/g, ' ').replace(/\s+/g, ' ').trim()
}

// Word-overlap ratio between two strings, 0..1, on normalised tokens. Deterministic.
// Used by the suggestion stage to measure how well a piece of evidence actually
// supports a gap, so risk is set in code rather than by the model grading itself.
export function overlapRatio(a: string, b: string): number {
  const wa = new Set(normSkill(a).split(' ').filter((w) => w.length > 2))
  const wb = new Set(normSkill(b).split(' ').filter((w) => w.length > 2))
  if (wa.size === 0 || wb.size === 0) return 0
  let hits = 0
  for (const w of wa) if (wb.has(w)) hits++
  return hits / Math.min(wa.size, wb.size)
}

function cvHasSkill(cvSkills: string[], jdSkill: string): boolean {
  const target = normSkill(jdSkill)
  if (!target) return false
  return cvSkills.some((raw) => {
    const c = normSkill(raw)
    if (!c) return false
    return c === target || c.includes(target) || target.includes(c)
  })
}

function pct(matched: number, total: number): number {
  if (total <= 0) return 100
  return Math.round((matched / total) * 100)
}
function clamp0to100(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)))
}
function distributionScore(matchedRequired: number, bulletCount: number): number {
  if (matchedRequired <= 0) return 0
  if (bulletCount <= 0) return 40
  const ratio = matchedRequired / Math.max(bulletCount, matchedRequired)
  return clamp0to100(40 + ratio * 60)
}

export function scoreMatch(jd: ExtractedJD, cv: ExtractedCV): ScoreBreakdown {
  const matchedRequired: string[] = []
  const missingRequired: string[] = []
  for (const skill of jd.requiredSkills) {
    (cvHasSkill(cv.skills, skill) ? matchedRequired : missingRequired).push(skill)
  }
  const matchedNiceToHave: string[] = []
  const missingNiceToHave: string[] = []
  for (const skill of jd.niceToHave) {
    (cvHasSkill(cv.skills, skill) ? matchedNiceToHave : missingNiceToHave).push(skill)
  }
  const requiredCoverage   = pct(matchedRequired.length, jd.requiredSkills.length)
  const niceToHaveCoverage = pct(matchedNiceToHave.length, jd.niceToHave.length)
  const quantificationRate = cv.bulletCount > 0
    ? clamp0to100((cv.quantifiedBullets / cv.bulletCount) * 100) : 0
  const sections = [cv.hasSummary, cv.hasSkills, cv.hasExperience, cv.hasEducation]
  const sectionCompleteness = clamp0to100((sections.filter(Boolean).length / sections.length) * 100)
  const keywordDistribution = distributionScore(matchedRequired.length, cv.bulletCount)
  const overallScore = clamp0to100(
    0.55 * requiredCoverage + 0.15 * niceToHaveCoverage + 0.15 * quantificationRate +
    0.05 * sectionCompleteness + 0.10 * keywordDistribution,
  )
  return { overallScore, requiredCoverage, niceToHaveCoverage, quantificationRate,
    sectionCompleteness, keywordDistribution, matchedRequired, missingRequired,
    matchedNiceToHave, missingNiceToHave }
}

export function fitLabel(score: number): string {
  if (score >= 80) return 'Strong match. Minor tailoring only.'
  if (score >= 65) return 'Good match. A few gaps to close.'
  if (score >= 45) return 'Partial match. Some important gaps.'
  if (score >= 25) return 'Low match. Significant gaps to address.'
  return 'Very low match. This role needs substantial work.'
}
