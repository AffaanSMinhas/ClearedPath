// CLEARPATH - _shared/evidence.ts
// Loads the candidate's REAL experience from the database, so every suggestion is
// grounded in something they actually did. Lifted from the working v48 loader -
// this part was never the problem, so it carries over unchanged.

import { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import type { EvidenceSource } from './suggest.ts'

type JsonMap = Record<string, unknown>

function asString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function splitRawText(text: string): string[] {
  return text.split(/\n+|(?<=\.)\s+(?=[A-Z])/).map((s) => s.trim()).filter((s) => s.length > 0)
}

function extractItemLabel(text: string): string {
  const firstSentence = text.split(/[.\n]/)[0]?.trim() ?? ''
  return firstSentence.slice(0, 60)
}

export async function loadEvidenceSources(admin: SupabaseClient, userId: string): Promise<EvidenceSource[]> {
  const sources: EvidenceSource[] = []

  const [workRes, miscRes] = await Promise.all([
    admin.from('work_experience').select('id, job_title, company, bullet_points, description').eq('user_id', userId).order('start_date', { ascending: false }),
    admin.from('miscellaneous_sections').select('id, section_name, raw_text, content').eq('user_id', userId),
  ])

  for (const row of (workRes.data ?? []) as JsonMap[]) {
    const bullets = Array.isArray(row.bullet_points)
      ? (row.bullet_points as unknown[]).filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
      : []
    const desc = typeof row.description === 'string' && row.description.trim() ? [row.description.trim()] : []
    const items = [...bullets, ...desc]
    if (!items.length) continue
    const label = [row.job_title, row.company].filter(Boolean).join(' @ ') || 'Work experience'
    sources.push({ sourceId: `work::${row.id}`, sourceType: 'work', sourceLabel: label, items })
  }

  for (const row of (miscRes.data ?? []) as JsonMap[]) {
    const sectionName = asString(row.section_name) || 'Additional experience'
    const contentItems = Array.isArray(row.content)
      ? (row.content as unknown[]).filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
      : []
    const allItems = contentItems.length
      ? contentItems
      : (typeof row.raw_text === 'string' && row.raw_text.trim() ? splitRawText(row.raw_text) : [])
    if (!allItems.length) continue

    const capped = allItems.slice(0, 8)
    for (let i = 0; i < capped.length; i++) {
      const itemText = capped[i].trim()
      if (!itemText) continue
      const itemLabel = extractItemLabel(itemText) || `${sectionName} (${i + 1})`
      sources.push({
        sourceId:    `misc::${row.id}::${i}`,
        sourceType:  'misc',
        sourceLabel: itemLabel,
        items:       [itemText],
      })
    }
  }

  return sources
}
