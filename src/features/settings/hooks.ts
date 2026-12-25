import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Permission, Role } from '@/lib/permissions'
import { sessionKey } from '@/lib/query-client'
import { useApiMutation } from '@/lib/use-api-mutation'
import { settingsApi } from './api'
import type { EInvoicingInput, FirmInput, TaxRateInput, TemplateEditInput, UserFilters, UserInput } from './types'

export const useUsers = (filters: UserFilters) =>
  useQuery({ queryKey: ['settings', 'users', filters], queryFn: ({ signal }) => settingsApi.users(filters, signal), placeholderData: keepPreviousData })
export const useRoles = () => useQuery({ queryKey: ['settings', 'roles'], queryFn: ({ signal }) => settingsApi.roles(signal) })
export const useTaxRates = () => useQuery({ queryKey: ['settings', 'tax-rates'], queryFn: ({ signal }) => settingsApi.taxRates(signal) })
export const useSettingsTemplates = () => useQuery({ queryKey: ['settings', 'templates'], queryFn: ({ signal }) => settingsApi.templates(signal) })
export const useSettingsTemplate = (id: string) =>
  useQuery({ queryKey: ['settings', 'template', id], queryFn: ({ signal }) => settingsApi.template(id, signal), enabled: id !== '' })
export const useFirm = () => useQuery({ queryKey: ['settings', 'firm'], queryFn: ({ signal }) => settingsApi.firm(signal) })
export const useEInvoicingSettings = () =>
  useQuery({ queryKey: ['settings', 'e-invoicing'], queryFn: ({ signal }) => settingsApi.eInvoicing(signal) })
export const useSettingsActivity = (area: string) =>
  useQuery({ queryKey: ['settings', 'activity', area], queryFn: ({ signal }) => settingsApi.activity(area, signal) })

/** One's own name or permissions may have changed, so the signed-in user is read again as well. */
function useRefreshSession() {
  const client = useQueryClient()
  return async <T,>(answer: Promise<T>) => {
    const result = await answer
    await client.invalidateQueries({ queryKey: sessionKey })
    return result
  }
}

export function useSaveUser(id?: string) {
  const refresh = useRefreshSession()
  return useApiMutation((input: UserInput) => refresh(id ? settingsApi.updateUser(id, input) : settingsApi.inviteUser(input)))
}
export const useSetUserActive = () => useApiMutation(({ id, active }: { id: string; active: boolean }) => settingsApi.setUserActive(id, active))
export function useUpdateRole() {
  const refresh = useRefreshSession()
  return useApiMutation(({ role, permissions }: { role: Role; permissions: Permission[] }) => refresh(settingsApi.updateRole(role, permissions)))
}
export const useAddTaxRate = () => useApiMutation((input: TaxRateInput) => settingsApi.addTaxRate(input))
export const useRemoveTaxRate = () => useApiMutation(settingsApi.removeTaxRate)
export const useSaveTemplate = (id?: string) =>
  useApiMutation((input: TemplateEditInput) => (id ? settingsApi.updateTemplate(id, input) : settingsApi.createTemplate(input)))
export const useSetTemplateActive = () => useApiMutation(({ id, active }: { id: string; active: boolean }) => settingsApi.setTemplateActive(id, active))
export const useSaveFirm = () => useApiMutation((input: FirmInput) => settingsApi.updateFirm(input))
export const useSaveEInvoicing = () => useApiMutation((input: EInvoicingInput) => settingsApi.updateEInvoicing(input))
