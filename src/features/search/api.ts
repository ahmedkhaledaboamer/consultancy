import { api, type Resource } from '@/lib/api-client'
import type { LocalizedText } from '@/lib/types'

export type SearchType = 'client' | 'matter' | 'case' | 'hearing' | 'deadline' | 'advocate' | 'invoice' | 'document' | 'task' | 'entry' | 'employee'

export interface SearchHit {
  type: SearchType
  id: string
  reference: string
  title: LocalizedText
}

export const searchApi = {
  search: async (q: string, signal?: AbortSignal) =>
    (await api.get<Resource<SearchHit[]>>('/search', { params: { q }, signal })).data,
}
