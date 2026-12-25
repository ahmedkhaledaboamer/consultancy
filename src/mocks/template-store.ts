import type { TemplateDetail, TemplateItem } from '@/features/settings/types'
import { person } from './access'
import { db } from './db'
import type { DbTemplate } from './db/types-office'
import { LABELS, TEMPLATES } from './templates'

/** The templates of the firm: the ones that came with the system, with later changes on top, and the added ones. */
export function allTemplates(): DbTemplate[] {
  const untouched = TEMPLATES.filter((original) => !db.templates.some((row) => row.id === original.id))
  return [
    ...untouched.map((row): DbTemplate => ({ ...row, category: row.category as DbTemplate['category'], active: true, updated: null })),
    ...db.templates,
  ].toSorted((a, b) => a.id.localeCompare(b.id))
}

/** What can be chosen for a new document. */
export const activeTemplates = () => allTemplates().filter((row) => row.active)

export const toTemplateItem = ({ id, name, description, category, language, active, updated }: DbTemplate): TemplateItem => ({
  id, name, description, category, language, active, updated: updated && { by: person(updated.by), at: updated.at },
})

export const templateFields = () => Object.entries(LABELS).map(([key, label]) => ({ key, label }))

export const toTemplateDetail = (row: DbTemplate): TemplateDetail => ({
  ...toTemplateItem(row), title: row.title, paragraphs: row.paragraphs, fields: templateFields(),
})

/** Fields in the text that the system cannot fill in. */
export const unknownFields = (texts: string[]) =>
  [...new Set(texts.flatMap((text) => [...text.matchAll(/\{\{\s*([^{}]*?)\s*\}\}/g)].map((m) => m[1]!)))].filter((key) => !(key in LABELS))
