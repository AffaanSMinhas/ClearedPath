import { callLLM } from './llm.ts'
import type { ExtractedJD, ExtractedCV } from './scoring.ts'
export type ExtractionResult = { jd: ExtractedJD; cv: ExtractedCV }
const SYSTEM = `You are a precise information extractor for a UK CV analysis tool.
Return STRUCTURED DATA ONLY as valid JSON in exactly this shape, no code fences:
{"jd":{"requiredSkills":[],"niceToHave":[],"yearsRequired":null,"education":null,"seniority":null,"company":null,"jobTitle":null,"location":null},"cv":{"skills":[],"yearsExperience":null,"education":null,"hasSummary":false,"hasSkills":false,"hasExperience":false,"hasEducation":false,"bulletCount":0,"quantifiedBullets":0}}`
function toStringArray(v: unknown): string[] { return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).map((x) => x.trim()) : [] }
function toIntOrNull(v: unknown): number | null { return typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : null }
function toStrOrNull(v: unknown): string | null { return typeof v === 'string' && v.trim() ? v.trim() : null }
function toBool(v: unknown): boolean { return v === true }
function toInt(v: unknown): number { return typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.round(v)) : 0 }
function stripFences(raw: string): string { return raw.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```$/i, '').trim() }
export async function extractJDandCV(jobDescription: string, careerProfile: string): Promise<ExtractionResult> {
  const user = `JOB DESCRIPTION:\n${jobDescription}\n\nCANDIDATE PROFILE:\n${careerProfile}`
  const raw = await callLLM(SYSTEM, user, { maxTokens: 1500, temperature: 0, label: 'extract' })
  const cleaned = stripFences(raw)
  const start = cleaned.indexOf('{'); const end = cleaned.lastIndexOf('}')
  const json = start >= 0 && end > start ? cleaned.slice(start, end + 1) : cleaned
  let parsed: Record<string, any>
  try { parsed = JSON.parse(json) } catch (err) { throw new Error(`extract: invalid JSON (${err instanceof Error ? err.message : String(err)})`) }
  const jdRaw = (parsed.jd ?? {}) as Record<string, unknown>
  const cvRaw = (parsed.cv ?? {}) as Record<string, unknown>
  const jd: ExtractedJD = { requiredSkills: toStringArray(jdRaw.requiredSkills), niceToHave: toStringArray(jdRaw.niceToHave), yearsRequired: toIntOrNull(jdRaw.yearsRequired), education: toStrOrNull(jdRaw.education), seniority: toStrOrNull(jdRaw.seniority), company: toStrOrNull(jdRaw.company), jobTitle: toStrOrNull(jdRaw.jobTitle), location: toStrOrNull(jdRaw.location) }
  const cv: ExtractedCV = { skills: toStringArray(cvRaw.skills), yearsExperience: toIntOrNull(cvRaw.yearsExperience), education: toStrOrNull(cvRaw.education), hasSummary: toBool(cvRaw.hasSummary), hasSkills: toBool(cvRaw.hasSkills), hasExperience: toBool(cvRaw.hasExperience), hasEducation: toBool(cvRaw.hasEducation), bulletCount: toInt(cvRaw.bulletCount), quantifiedBullets: toInt(cvRaw.quantifiedBullets) }
  return { jd, cv }
}
