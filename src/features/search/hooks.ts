import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { searchApi } from './api'

export const MIN_QUERY_LENGTH = 2

export const useSearch = (query: string) =>
  useQuery({
    queryKey: ['search', query],
    queryFn: ({ signal }) => searchApi.search(query, signal),
    enabled: query.length >= MIN_QUERY_LENGTH,
    placeholderData: keepPreviousData,
  })
