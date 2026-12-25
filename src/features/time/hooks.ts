import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useApiMutation } from '@/lib/use-api-mutation'
import { timeApi } from './api'
import type { TimeFilters, TimeInput } from './types'

export const useTimer = (enabled: boolean) =>
  useQuery({ queryKey: ['time', 'timer'], queryFn: ({ signal }) => timeApi.timer(signal), enabled })
export const useWeek = (date: string) =>
  useQuery({ queryKey: ['time', 'week', date], queryFn: ({ signal }) => timeApi.week(date, signal), placeholderData: keepPreviousData })
export const useRate = (matter: string) =>
  useQuery({ queryKey: ['time', 'rate', matter], queryFn: ({ signal }) => timeApi.rate(matter, signal), enabled: matter !== '' })
export const useTimePeople = (enabled: boolean) =>
  useQuery({ queryKey: ['time', 'people'], queryFn: ({ signal }) => timeApi.people(signal), enabled })
export const useTimeEntries = (filters: TimeFilters) =>
  useQuery({
    queryKey: ['time', 'list', filters],
    queryFn: ({ signal }) => timeApi.list(filters, signal),
    placeholderData: keepPreviousData,
  })

export const useStartTimer = () => useApiMutation(timeApi.startTimer)
export const useStopTimer = () => useApiMutation(() => timeApi.stopTimer())
export const useDiscardTimer = () => useApiMutation(() => timeApi.discardTimer())
export const useSaveEntry = (id?: string) =>
  useApiMutation((input: TimeInput) => (id ? timeApi.update(id, input) : timeApi.create(input)))
export const useRemoveEntry = () => useApiMutation(timeApi.remove)
export const useSubmitTime = () => useApiMutation(timeApi.submit)
export const useApproveTime = () => useApiMutation(timeApi.approve)
export const useRejectTime = () => useApiMutation(({ id, reason }: { id: string; reason: string }) => timeApi.reject(id, reason))
