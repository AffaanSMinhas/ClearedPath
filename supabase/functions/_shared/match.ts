import { extractJDandCV } from './extract.ts'
import { scoreMatch, fitLabel, type ScoreBreakdown, type ExtractedJD } from './scoring.ts'
export type MatchResponse = {
  overallScore: number; keywordScore: number; experienceScore: number; formatScore: number
  matchedKeywords: string[]; missingKeywords: string[]; strengths: string[]; gaps: string[]
  improvements: string[]; topTip: string; hiringSummary: string
  extractedCompany: string | null; extractedJobTitle: string | null; extractedLocation: string | null
  breakdown: ScoreBreakdown
}
function buildResponse(jd: ExtractedJD, b: ScoreBreakdown): MatchResponse {
  const gaps = b.missingRequired.map((skill) => `Missing: ${skill}`)
  const strengths = b.matchedRequired.slice(0, 8).map((s) => `Evidenced: ${s}`)
  const topTip = b.missingRequired.length ? `Focus first on: ${b.missingRequired.slice(0, 3).join(', ')}.` : 'Your profile covers the required skills. Tighten wording to mirror the job description.'
  return { overallScore: b.overallScore, keywordScore: b.requiredCoverage,
    experienceScore: Math.round((b.quantificationRate + b.keywordDistribution) / 2),
    formatScore: b.sectionCompleteness, matchedKeywords: b.matchedRequired, missingKeywords: b.missingRequired,
    strengths, gaps, improvements: [], topTip, hiringSummary: fitLabel(b.overallScore),
    extractedCompany: jd.company, extractedJobTitle: jd.jobTitle, extractedLocation: jd.location, breakdown: b }
}
export async function runMatch(jobDescription: string, careerProfile: string): Promise<MatchResponse> {
  const { jd, cv } = await extractJDandCV(jobDescription, careerProfile)
  return buildResponse(jd, scoreMatch(jd, cv))
}
