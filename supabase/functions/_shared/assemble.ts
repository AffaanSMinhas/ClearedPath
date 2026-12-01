// CLEARPATH - _shared/assemble.ts   (Stage 4, clean rebuild against PIPELINE_CONTRACT)
// Applies confirmed improvements to the original CV. Output IS the CV text, so there
// is no JSON to parse. One LLM call, plain-text out. No validation web.

import { callLLM } from './llm.ts'

export type Improvement = { gapText: string; originalBullet: string; improvedBullet: string }

const SYSTEM = `You are a UK CV editor. You receive the candidate's original CV and a
list of confirmed improvements. Apply them EXACTLY and change nothing else.

Rules:
- For each improvement with an originalBullet, replace that exact line with the
  improvedBullet. If originalBullet is empty, add the improvedBullet under the most
  relevant existing heading.
- Preserve every other line, all headings, order, and formatting verbatim.
- Do not invent content, numbers, or sections. Do not restyle untouched text.
- British English. No em dashes.
- Output ONLY the finished CV as plain text. No commentary, no code fences.`

export async function runAssemble(
  originalCvText: string,
  improvements: Improvement[],
): Promise<string> {
  const changeList = improvements.map((imp, i) =>
    `${i + 1}. ${imp.originalBullet ? `REPLACE:\n"${imp.originalBullet}"\nWITH:\n"${imp.improvedBullet}"` : `ADD (no original):\n"${imp.improvedBullet}"`}`
  ).join('\n\n')

  const user = `ORIGINAL CV:\n${originalCvText}\n\nCONFIRMED IMPROVEMENTS:\n${changeList}\n\nReturn the full updated CV.`

  const cv = await callLLM(SYSTEM, user, { maxTokens: 3500, temperature: 0.3, label: 'assemble' })
  return cv.trim()
}
