import { api, type Paginated, type Resource } from '@/lib/api-client'
import type { Permission, Role } from '@/lib/permissions'
import type { ActivityItem, LocalizedText } from '@/lib/types'
import type {
  EInvoicingInput, EInvoicingSettings, FirmInput, FirmSettings, PermissionMatrix, TaxCategoryRates, TaxRateInput, TemplateDetail, TemplateEditInput,
  TemplateItem, UserAccount, UserFilters, UserInput,
} from './types'

const data = async <T>(answer: Promise<Resource<T>>) => (await answer).data
const get = <T>(path: string, signal?: AbortSignal) => data(api.get<Resource<T>>(path, { signal }))

export const settingsApi = {
  users: (filters: UserFilters, signal?: AbortSignal) => api.get<Paginated<UserAccount>>('/settings/users', { params: { ...filters }, signal }),
  inviteUser: (input: UserInput) => data(api.post<Resource<UserAccount>>('/settings/users', input)),
  updateUser: (id: string, input: UserInput) => data(api.put<Resource<UserAccount>>(`/settings/users/${id}`, input)),
  setUserActive: (id: string, active: boolean) =>
    data(api.post<Resource<UserAccount>>(`/settings/users/${id}/${active ? 'activate' : 'deactivate'}`)),

  roles: (signal?: AbortSignal) => get<PermissionMatrix>('/settings/roles', signal),
  updateRole: (role: Role, permissions: Permission[]) => data(api.put<Resource<PermissionMatrix>>(`/settings/roles/${role}`, { permissions })),

  taxRates: (signal?: AbortSignal) => get<TaxCategoryRates[]>('/settings/tax-rates', signal),
  addTaxRate: (input: TaxRateInput) => data(api.post<Resource<TaxCategoryRates[]>>('/settings/tax-rates', input)),
  removeTaxRate: (id: string) => api.delete<void>(`/settings/tax-rates/${id}`),

  templates: (signal?: AbortSignal) =>
    api.get<Resource<TemplateItem[]> & { meta: { fields: { key: string; label: LocalizedText }[] } }>('/settings/templates', { signal }),
  template: (id: string, signal?: AbortSignal) => get<TemplateDetail>(`/settings/templates/${id}`, signal),
  createTemplate: (input: TemplateEditInput) => data(api.post<Resource<TemplateDetail>>('/settings/templates', input)),
  updateTemplate: (id: string, input: TemplateEditInput) => data(api.put<Resource<TemplateDetail>>(`/settings/templates/${id}`, input)),
  setTemplateActive: (id: string, active: boolean) => data(api.post<Resource<TemplateDetail>>(`/settings/templates/${id}/status`, { active })),

  firm: (signal?: AbortSignal) => get<FirmSettings>('/settings/firm', signal),
  updateFirm: (input: FirmInput) => data(api.put<Resource<FirmSettings>>('/settings/firm', input)),

  eInvoicing: (signal?: AbortSignal) => get<EInvoicingSettings>('/settings/e-invoicing', signal),
  updateEInvoicing: (input: EInvoicingInput) => data(api.put<Resource<EInvoicingSettings>>('/settings/e-invoicing', input)),

  activity: (area: string, signal?: AbortSignal) =>
    data(api.get<Resource<ActivityItem[]>>('/settings/activity', { params: { area }, signal })),
}
