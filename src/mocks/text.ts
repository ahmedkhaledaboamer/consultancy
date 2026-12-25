/** Ignores case, Arabic diacritics and the usual alef, yaa and taa marbuta variants. */
export const normalize = (value: string) =>
  value
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')

/** Company suffixes and articles say nothing about who somebody is. */
const NOISE = new Set(['llc', 'fzco', 'fze', 'fz', 'ltd', 'limited', 'al', 'el', 'dr', 'ذمم', 'ممح', 'المحدوده'])

export function nameTokens(name: string): string[] {
  return normalize(name)
    .replaceAll('.', '')
    .split(/[^\p{L}\p{N}]+/u)
    .filter((token) => token && !NOISE.has(token))
    .map((token) => (token.length > 4 ? token.replace(/^ال/, '') : token))
}

function editDistance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    row = next
  }
  return row[b.length]!
}

/** Below this, two words are different words rather than two spellings. */
const SAME_WORD = 0.75

function wordSimilarity(a: string, b: string): number {
  const similarity = 1 - editDistance(a, b) / Math.max(a.length, b.length)
  return similarity >= SAME_WORD ? similarity : 0
}

/** 0 to 100. 100 means the same name once spelling variants are ignored. */
export function nameScore(query: string, candidate: string): number {
  const wanted = nameTokens(query)
  const found = nameTokens(candidate)
  if (wanted.length === 0 || found.length === 0) return 0
  const matched = wanted.reduce((total, word) => total + Math.max(...found.map((other) => wordSimilarity(word, other))), 0)
  return Math.round(Math.min(1, (0.7 * matched) / wanted.length + (0.3 * matched) / found.length) * 100)
}

const plainIdentifier = (value: string) => normalize(value).replace(/[^\p{L}\p{N}]/gu, '')

export function sameIdentifier(a: string, b: string): boolean {
  const plain = plainIdentifier(a)
  return plain.length >= 4 && plain === plainIdentifier(b)
}
