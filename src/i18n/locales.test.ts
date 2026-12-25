import { expect, it } from 'vitest'
import { resources } from './resources'

const PLURAL = /_(zero|one|two|few|many|other)$/

function flatten(value: object, prefix = ''): [string, string][] {
  return Object.entries(value).flatMap(([key, child]: [string, string | object]) =>
    typeof child === 'string' ? [[prefix + key, child] as [string, string]] : flatten(child, `${prefix}${key}.`),
  )
}

const en = new Map(flatten(resources.en))
const ar = new Map(flatten(resources.ar))
const base = (keys: Iterable<string>) => [...new Set([...keys].map((key) => key.replace(PLURAL, '')))].sort()

it('has the same keys in both languages', () => {
  expect(base(ar.keys())).toEqual(base(en.keys()))
})

it('has every Arabic plural form', () => {
  const plurals = base([...ar.keys()].filter((key) => PLURAL.test(key)))
  expect(plurals.length).toBeGreaterThan(0)
  for (const key of plurals) {
    for (const form of ['zero', 'one', 'two', 'few', 'many', 'other']) {
      expect(ar.has(`${key}_${form}`), `${key}_${form}`).toBe(true)
    }
  }
})

it('has no empty text', () => {
  for (const [key, text] of [...en, ...ar]) expect(text.trim(), key).not.toBe('')
})
