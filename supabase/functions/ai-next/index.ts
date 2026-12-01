// CLEARPATH - ai-next - clean rebuild
//
// Isolated new function. Does NOT touch the live `ai` function. Routes:
//   GET  /ai-next/ping2                - provider abstraction health check
//   POST /ai-next/match                - match stage (one LLM call + deterministic scoring)
//   POST /ai-next/cleared-suggestions  - gap -> grounded suggestions, deterministic risk
//
// Group 6 infra (auth, plan, rate limit) carried over unchanged. Group 1 pipeline
// is the new _shared modules. Group 2 scoring is deterministic. Groups 3 and 5 absent.

// Provide Deno/TypeScript with types for the remote ESM package to avoid
// "Cannot find module" errors in local type-checking/build environments.
// The @deno-types directive points to the type declarations for the package.
// Provide Deno/TypeScript with types for the remote ESM package to avoid
// "Cannot find module" errors in local type-checking/build environments.
// The @deno-types directive points to the type declarations for the package.
// @deno-types="https://esm.sh/@supabase/supabase-js@2/dist/types/index.d.ts"
import { createClient, SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { getCorsHeaders, handleCors, jsonOk, jsonError } from '../_shared/cors.ts'
import { callLLM, llmInfo } from '../_shared/llm.ts'
import { runMatch } from '../_shared/match.ts'
import { runSuggestions } from '../_shared/suggest.ts'
import { runBullets } from '../_shared/bullets.ts'
import { runAssemble, type Improvement } from '../_shared/assemble.ts'
import { loadEvidenceSources } from '../_shared/evidence.ts'

// Deno is provided in the Supabase Edge runtime. Declare it for TypeScript to avoid
// "Cannot find name 'Deno'" errors in local type-checking/build environments.
declare const Deno: any

type JsonMap = Record<string, unknown>
type Plan = 'free' | 'pro'
type AuthUser = { id: string; user_metadata: Record<string, unknown> }

const MAX_JD_CHARS      = 8_000
const MAX_PROFILE_CHARS = 15_000
const MAX_GAP_CHARS     = 500
const USER_RATE_LIMITS: Record<Plan, number> = { free: 20, pro: 200 }

// ── Group 6 helpers (carried over unchanged) ─────────────────────────────────
function getEnv(name: string): string {
  const value = Deno.env.get(name)
  if (!value) throw new Error(`${name} is not set`)
  return value
}
function isPlainObject(value: unknown): value is JsonMap {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
function asString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}
function clampText(value: unknown, maxChars: number): string {
  return asString(value).slice(0, maxChars)
}
function stringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).map((x) => x.trim()) : []
}
function normalisePlan(value: unknown): Plan {
  return value === 'pro' ? 'pro' : 'free'
}
function getErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}
async function readJsonBody(req: Request): Promise<JsonMap> {
  try {
    const body = await req.json()
    return isPlainObject(body) ? body : {}
  } catch {
    return {}
  }
}
function makeAdmin(): SupabaseClient {
  return createClient(getEnv('SUPABASE_URL'), getEnv('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } })
}
function makeAnonClient(): SupabaseClient {
  return createClient(getEnv('SUPABASE_URL'), getEnv('SUPABASE_ANON_KEY'), { auth: { persistSession: false } })
}
async function getAuthUser(req: Request): Promise<{ user: AuthUser } | null> {
  const h = req.headers.get('Authorization')
  if (!h?.startsWith('Bearer ')) return null
  const token = h.replace('Bearer ', '').trim()
  if (!token) return null
  const sb = makeAnonClient()
  const { data, error } = await sb.auth.getUser(token)
  if (error || !data.user) { if (error) console.error('[getAuthUser]', error.message); return null }
  return { user: { id: data.user.id, user_metadata: (data.user.user_metadata ?? {}) as Record<string, unknown> } }
}
async function getPlan(admin: SupabaseClient, userId: string): Promise<Plan> {
  const { data, error } = await admin.from('profiles').select('plan').eq('id', userId).maybeSingle()
  if (error) { console.error('[getPlan]', error.message); return 'free' }
  return normalisePlan(data?.plan)
}
async function checkUserRateLimit(admin: SupabaseClient, userId: string, plan: Plan): Promise<{ ok: boolean; error?: string }> {
  const limit = USER_RATE_LIMITS[plan] ?? USER_RATE_LIMITS.free
  const windowStart = new Date(Date.now() - 60 * 60 * 1000).toISOString()
  const { count, error: countError } = await admin.from('ai_rate_limits').select('id', { count: 'exact', head: true }).eq('user_id', userId).gte('created_at', windowStart)
  if (countError) { console.error('[checkUserRateLimit:count]', countError.message); return { ok: true } }
  if ((count ?? 0) >= limit) return { ok: false, error: 'Rate limit reached. Please try again later.' }
  const { error: insertError } = await admin.from('ai_rate_limits').insert({ user_id: userId })
  if (insertError) console.error('[checkUserRateLimit:insert]', insertError.message)
  return { ok: true }
}

// ── /ping2 ───────────────────────────────────────────────────────────────────
async function handlePing2(origin: string | null): Promise<Response> {
  try {
    const text = await callLLM('Health check.', 'Reply with only the word OK.', { maxTokens: 200, label: 'ping2' })
    return jsonOk({ ok: true, ...llmInfo(), response: text.slice(0, 20) }, origin)
  } catch (err) {
    return jsonOk({ ok: false, ...llmInfo(), error: getErrorMessage(err) }, origin)
  }
}

// ── /match ───────────────────────────────────────────────────────────────────
async function handleMatch(req: Request, origin: string | null, userId: string, plan: Plan, admin: SupabaseClient): Promise<Response> {
  const body = await readJsonBody(req)
  const jobDescription = clampText(body.jobDescription, MAX_JD_CHARS)
  const careerProfile  = clampText(body.careerProfile, MAX_PROFILE_CHARS)

  if (!jobDescription) return jsonError('Job description is required.', 400, origin)
  if (!careerProfile)  return jsonError('Career profile is required.', 400, origin)

  const rl = await checkUserRateLimit(admin, userId, plan)
  if (!rl.ok) return jsonError(rl.error!, 429, origin)

  try {
    const match = await runMatch(jobDescription, careerProfile)
    return jsonOk({ match }, origin)
  } catch (err) {
    console.error('[match]', getErrorMessage(err))
    return jsonError('Match analysis failed. Please try again.', 500, origin)
  }
}

// ── /cleared-suggestions ─────────────────────────────────────────────────────
async function handleClearedSuggestions(req: Request, origin: string | null, userId: string, plan: Plan, admin: SupabaseClient): Promise<Response> {
  const body = await readJsonBody(req)
  const jobDescription = clampText(body.jobDescription, MAX_JD_CHARS)
  const gapRequirement = clampText(body.gapRequirement, MAX_GAP_CHARS)

  if (!gapRequirement) return jsonError('Gap requirement is required.', 400, origin)

  const rl = await checkUserRateLimit(admin, userId, plan)
  if (!rl.ok) return jsonError(rl.error!, 429, origin)

  try {
    const sources = await loadEvidenceSources(admin, userId)
    if (!sources.length) return jsonOk({ suggestions: [] }, origin)
    const suggestions = await runSuggestions(gapRequirement, jobDescription, sources)
    return jsonOk({ suggestions }, origin)
  } catch (err) {
    console.error('[cleared-suggestions]', getErrorMessage(err))
    return jsonError('Could not generate suggestions. Please try again.', 500, origin)
  }
}

// ── /impact-bullets ──────────────────────────────────────────────────────────
async function handleImpactBullets(req: Request, origin: string | null, userId: string, plan: Plan, admin: SupabaseClient): Promise<Response> {
  const body = await readJsonBody(req)
  const gapRequirement = clampText(body.gapRequirement, MAX_GAP_CHARS)
  const jobDescription = clampText(body.jobDescription, MAX_JD_CHARS)
  const excludedBullets = stringArray(body.excludedBullets)
  const suggestion = isPlainObject(body.selectedSuggestion) ? body.selectedSuggestion : null

  const suggestionText = suggestion ? asString(suggestion.text) : ''
  const sourceId       = suggestion ? asString(suggestion.sourceId) : ''
  if (!suggestionText || !sourceId) return jsonError('A selected suggestion is required.', 400, origin)

  const rl = await checkUserRateLimit(admin, userId, plan)
  if (!rl.ok) return jsonError(rl.error!, 429, origin)

  try {
    const sources = await loadEvidenceSources(admin, userId)
    const anchor = sources.find((s) => s.sourceId === sourceId) ?? sources[0]
    if (!anchor) return jsonError('No evidence found for this suggestion.', 400, origin)
    const result = await runBullets(gapRequirement, suggestionText, anchor, jobDescription, excludedBullets)
    return jsonOk(result, origin)
  } catch (err) {
    console.error('[impact-bullets]', getErrorMessage(err))
    return jsonError('Could not generate bullets. Please try again.', 500, origin)
  }
}


// ── /tailor ──────────────────────────────────────────────────────────────────
async function handleTailor(req: Request, origin: string | null, userId: string, plan: Plan, admin: SupabaseClient): Promise<Response> {
  const body = await readJsonBody(req)
  const originalCvText = clampText(body.originalCvText, MAX_PROFILE_CHARS)
  if (!originalCvText) return jsonError('Original CV text is required.', 400, origin)

  const raw = Array.isArray(body.committedImprovements) ? body.committedImprovements : []
  const improvements: Improvement[] = raw
    .filter(isPlainObject)
    .map((o) => ({ gapText: asString(o.gapText), originalBullet: asString(o.originalBullet), improvedBullet: asString(o.improvedBullet) }))
    .filter((i) => i.improvedBullet)
  if (!improvements.length) return jsonError('No improvements to apply.', 400, origin)

  const rl = await checkUserRateLimit(admin, userId, plan)
  if (!rl.ok) return jsonError(rl.error!, 429, origin)

  try {
    const tailoredCV = await runAssemble(originalCvText, improvements)
    return jsonOk({ tailoredCV, remaining: null }, origin)
  } catch (err) {
    console.error('[tailor]', getErrorMessage(err))
    return jsonError('Could not assemble the CV. Please try again.', 500, origin)
  }
}

// ── router ───────────────────────────────────────────────────────────────────
async function handleAuthedRoute(req: Request, origin: string | null, path: string): Promise<Response> {
  const auth = await getAuthUser(req)
  if (!auth) return jsonError('Not authenticated.', 401, origin)
  const admin = makeAdmin()
  const plan  = await getPlan(admin, auth.user.id)
  if (path.endsWith('/match')) return handleMatch(req, origin, auth.user.id, plan, admin)
  if (path.endsWith('/cleared-suggestions')) return handleClearedSuggestions(req, origin, auth.user.id, plan, admin)
  if (path.endsWith('/impact-bullets')) return handleImpactBullets(req, origin, auth.user.id, plan, admin)
  if (path.endsWith('/tailor')) return handleTailor(req, origin, auth.user.id, plan, admin)
  return jsonError(`Unknown route: ${path}`, 404, origin)
}

async function handleRequest(req: Request): Promise<Response> {
  const origin = req.headers.get('origin')
  const cors = handleCors(req)
  if (cors) return cors
  const path = new URL(req.url).pathname
  if (path.endsWith('/ping2')) return handlePing2(origin)
  if (req.method !== 'POST') return jsonError('Method not allowed.', 405, origin)
  return handleAuthedRoute(req, origin, path)
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get('origin')
  try {
    return await handleRequest(req)
  } catch (err) {
    console.error('[unhandled]', getErrorMessage(err))
    return new Response(JSON.stringify({ error: 'Unexpected server error. Please try again.' }), {
      status: 500,
      headers: { ...getCorsHeaders(origin), 'Content-Type': 'application/json' },
    })
  }
})
