import type { AgreementInput } from '@/features/advocates/types'

/** The form with the file replaced by the id of its upload. */
export type AgreementRequest = Omit<AgreementInput, 'document'> & { document: string | null }
