import { MONEY, REQUIRED, SEARCH } from '../text'
import type { ContractModule } from '../types'

const FIELDS = {
  name_en: REQUIRED, name_ar: REQUIRED, firm_en: REQUIRED, firm_ar: REQUIRED, address: REQUIRED,
  licence_number: 'Required, not used by another advocate of the same authority.', authority_id: 'One of the licensing authorities.', licence_expires_on: 'Required, `YYYY-MM-DD`.',
  phone: 'Required, 7 to 20 digits, spaces, brackets or hyphens, with an optional leading `+`.', email: 'Required, an email address.',
  court_ids: 'At least one court.', languages: 'At least one of the languages.',
}
const BY_CASE = 'Only cases the user may see. With `advocates.pay` all agreements, with the matter and case blanked out when it is confidential.'

export const advocates: ContractModule = {
  name: 'advocates',
  title: 'External advocates',
  description: 'Licensed advocates who plead for the firm’s clients, and what the firm agreed to pay them.',
  sources: ['src/features/advocates/types.ts', 'contract/wire/cases.ts', 'contract/wire/advocates.ts'],
  rename: { PaymentInput: 'AdvocatePaymentInput', PaymentMethod: 'AdvocatePaymentMethod' },
  operations: [
    {
      id: 'listAdvocates', method: 'get', path: '/advocates', service: ['advocatesApi.list'], access: 'advocates.view',
      summary: 'Advocates, with search and filters.',
      matter: 'Without `cases.view` the licence, courts and number of cases are null and the filters on them do nothing. Without `advocates.pay` the fees are null.',
      query: { search: `${SEARCH} Looks in the names, the firm and the licence number.`, licence: 'LicenceState|`valid`, `expiring` or `expired`.', court: 'A court id.' },
      ok: { status: 200, page: 'AdvocateListItem', sort: ['name', 'firm', 'licence', 'outstanding'], defaultSort: 'name' },
      rules: ['A licence is `expiring` from 60 days before its last day.', 'Sorting by a column the role may not see falls back to the default.'],
    },
    {
      id: 'listAdvocateOptions', method: 'get', path: '/advocates/options', service: ['advocatesApi.options'], access: 'cases.view',
      summary: 'All advocates for a choice, those with an expired licence included and marked.',
      ok: { status: 200, list: 'AdvocateRef' },
    },
    {
      id: 'createAdvocate', method: 'post', path: '/advocates', service: ['advocatesApi.save'], access: 'advocates.manage',
      summary: 'Adds an advocate.',
      body: 'AdvocateInput', validation: FIELDS,
      ok: { status: 201, one: 'Advocate' },
      audit: null,
    },
    {
      id: 'getAdvocate', method: 'get', path: '/advocates/{id}', service: ['advocatesApi.get'], access: 'advocates.view',
      summary: 'One advocate. `profile` is null for roles that only deal with fees.',
      ok: { status: 200, one: 'Advocate' },
    },
    {
      id: 'updateAdvocate', method: 'put', path: '/advocates/{id}', service: ['advocatesApi.save'], access: 'advocates.manage',
      summary: 'Changes an advocate, such as a renewed licence.',
      body: 'AdvocateInput', validation: FIELDS,
      ok: { status: 200, one: 'Advocate' },
      audit: null,
    },
    {
      id: 'listAdvocateCases', neverMissing: true, method: 'get', path: '/advocates/{id}/cases', service: ['advocatesApi.cases'], access: 'cases.view', matter: 'Cases the user may not see are left out.',
      summary: 'Cases assigned to the advocate.',
      ok: { status: 200, list: 'CaseListItem' },
      rules: ['The mock answers an empty list for an unknown advocate. The backend should answer 404.'],
    },
    {
      id: 'listAdvocateAgreements', neverMissing: true, method: 'get', path: '/advocates/{id}/agreements', service: ['advocatesApi.agreements'], access: 'advocates.view', matter: BY_CASE,
      summary: 'Fee agreements with their payments.',
      ok: { status: 200, list: 'FeeAgreementRow' },
      rules: ['`agreed` for a fee per hearing grows with every hearing of the case that has started.', 'The mock answers an empty list for an unknown advocate. The backend should answer 404.'],
    },
    {
      id: 'createAdvocateAgreement', method: 'post', path: '/advocates/{id}/agreements', service: ['advocatesApi.addAgreement'], access: 'advocates.manage',
      matter: 'The case must be visible to the user. Otherwise 422 on `case_id`.',
      summary: 'Records what was agreed for one case.',
      body: 'AgreementRequest',
      validation: {
        case_id: 'Required, a case assigned to this advocate that has no agreement with them yet.', basis: '`fixed`, `per_hearing` or `per_stage`.', rate: `${MONEY} Not for \`per_stage\`.`,
        stages: '`per_stage`: at least one, each with its own level and an amount above zero.', signed_on: 'Required, not in the future.', document: 'Empty, or a finished upload of this user.',
      },
      ok: { status: 201, one: 'FeeAgreementRow' },
      effects: ['The file is added to the documents of the matter.'],
      audit: 'Fee agreement added for {name}',
    },
    {
      id: 'recordAdvocatePayment', method: 'post', path: '/advocate-agreements/{id}/payments', service: ['advocatesApi.addPayment'], access: 'advocates.pay', financial: true,
      summary: 'Records a payment by the firm to an advocate.',
      body: 'PaymentInput',
      validation: { amount: `${MONEY} At most what is outstanding.`, paid_on: 'Required, not in the future and not in a closed month.', method: '`bank_transfer`, `cheque` or `cash`.', reference: 'Required, not used by another payment of the agreement.' },
      errors: { 409: 'A request with the same key is still running.' },
      ok: { status: 201, one: 'FeeAgreementRow' },
      rules: ['One person can record the payment alone. See the open questions.'],
      effects: ['The entry is in the books, on the day of the payment.'],
      audit: 'Advocate payment recorded (history of the case)',
    },
    {
      id: 'listAdvocateDocuments', neverMissing: true, method: 'get', path: '/advocates/{id}/documents', service: ['advocatesApi.documents'], access: 'cases.view', matter: 'Agreements of cases the user may not see are left out.',
      summary: 'The advocate’s own papers and the signed agreements, newest first.',
      ok: { status: 200, list: 'AttachedFile' },
      rules: ['The mock answers an empty list for an unknown advocate. The backend should answer 404.'],
    },
    {
      id: 'addAdvocateDocument', method: 'post', path: '/advocates/{id}/documents', service: ['advocatesApi.addDocument'], access: 'advocates.manage',
      summary: 'Adds a paper of the advocate, such as a copy of the licence.',
      body: 'AttachFileRequest', validation: { file: 'Required, a finished upload of this user.' },
      ok: { status: 201, one: 'AttachedFile' },
      audit: null,
    },
    {
      id: 'downloadAdvocateDocument', method: 'get', path: '/advocates/{id}/documents/{file}/file', service: ['advocatesApi.documentFile'], access: 'cases.view',
      summary: 'The file of a paper of the advocate.',
      errors: { 410: 'The file is no longer stored.' },
      ok: { status: 200, file: true },
      audit: null,
    },
  ],
}
