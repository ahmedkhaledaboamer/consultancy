import { EITHER_NAME, KEPT_TEXT, REASON, REQUIRED, SEARCH } from '../text'
import type { ContractModule } from '../types'

const CLIENT_FIELDS = {
  name_en: REQUIRED,
  name_ar: REQUIRED,
  consultant_id: 'Required, a user with the role partner or consultant.',
  phone: 'Required, 7 to 20 digits, spaces, brackets or hyphens, with an optional leading `+`.',
  email: 'Required, an email address.',
  address: 'Required. Building, office and street.',
  city: REQUIRED,
  country: 'Required, an ISO 3166 country code.',
  emirate: 'Required for an address in the UAE, one of the seven emirates.',
  participant_id: 'Empty or 10 digits: the number of the client on the e-invoicing network.',
  preferred_language: '`en` or `ar`.',
  source: 'One of the client sources.',
  nationality: 'Individual: required, an ISO 3166 country code.',
  id_type: 'Individual: `emirates_id` or `passport`.',
  id_number: 'Individual: required.',
  id_expires_on: 'Individual: required, `YYYY-MM-DD`.',
  licence_number: 'Company: required.',
  licence_authority: 'Company: one of the licence authorities.',
  licence_expires_on: 'Company: required, `YYYY-MM-DD`.',
  trn: 'Empty or 15 digits.',
  signatory_en: 'Company: required unless `signatory_ar` is filled in.',
  owners: 'Company: at least one. Every `percent` is above zero with up to 2 decimals, and together they are at most 100.',
}
const ADDRESS_RULES = [
  '`emirate` and `participant_id` are only kept for an address in the UAE, `region` only for one abroad. An e-invoice to a client abroad needs the region, so leaving it empty is allowed here and stops that e-invoice.',
  'An individual has a `trn` only with `in_business`: somebody who buys the services for a business of their own. Only then do they need e-invoices.',
]
const CONTACT_FIELDS = {
  name_en: EITHER_NAME,
  phone: 'Required unless there is an email. Same format as the phone of a client.',
  email: 'Empty or an email address.',
}
const OPEN_TO_STAFF = 'None. Clients are known to all staff with the permission. Counts leave out confidential matters the user may not see.'

export const clients: ContractModule = {
  name: 'clients',
  title: 'Clients and KYC',
  description: 'Clients, their contacts and the know-your-client file. Also the list of lawyers used by many forms.',
  sources: ['src/features/clients/types.ts', 'src/features/clients/api.ts', 'src/lib/types.ts', 'contract/wire/clients.ts', 'contract/wire/common.ts'],
  operations: [
    {
      id: 'listConsultants', method: 'get', path: '/consultants', service: ['clientsApi.consultants'], access: 'matters.view',
      summary: 'Everybody who can be responsible for a client, a matter or a case: partners and consultants.',
      ok: { status: 200, list: 'Consultant' },
      rules: ['Deactivated accounts are left out. Records that name one keep the name.'],
    },
    {
      id: 'listClients', method: 'get', path: '/clients', service: ['clientsApi.list'], access: 'clients.view', matter: OPEN_TO_STAFF,
      summary: 'Clients, with search and filters.',
      query: {
        search: `${SEARCH} Looks in the reference, both names, email, phone, ID, licence number and TRN.`,
        type: 'ClientType|A client type.', status: 'ClientStatus|`active` or `archived`.', risk: 'RiskLevel|A risk level.', consultant: 'The id of the responsible lawyer.',
        kyc: 'KycStatus|A KYC status. The mock supports it. No screen sends it yet.',
      },
      ok: { status: 200, page: 'ClientListItem', sort: ['name', 'created_on', 'risk', 'open_matters', 'id'], defaultSort: 'name' },
    },
    {
      id: 'findDuplicateClients', method: 'get', path: '/clients/duplicates', service: ['clientsApi.duplicates'], access: 'clients.manage',
      summary: 'Existing clients that look like the one being typed. At most 5.',
      query: {
        name_en: 'The English name.', name_ar: 'The Arabic name.', identifier: 'ID, passport or licence number, or TRN.', except: 'The client being edited.',
      },
      ok: { status: 200, list: 'DuplicateClient' },
      rules: ['A match is an equal identifier, or a name that is at least 85 percent alike after Arabic and Latin normalisation.', 'It is a warning. Saving is still allowed.'],
    },
    {
      id: 'createClient', method: 'post', path: '/clients', service: ['clientsApi.create'], access: 'clients.manage',
      summary: 'Adds a client.',
      body: 'ClientInput', validation: { type: '`individual` or `company`.', ...CLIENT_FIELDS },
      ok: { status: 201, one: 'Client' },
      rules: ADDRESS_RULES,
      effects: ['Opens an empty KYC file with status `pending` and the documents that the type of client needs.'],
      audit: 'Client record created',
    },
    {
      id: 'getClient', method: 'get', path: '/clients/{id}', service: ['clientsApi.get'], access: 'clients.view', matter: OPEN_TO_STAFF,
      summary: 'One client with details, contacts and KYC file.',
      ok: { status: 200, one: 'Client' },
      rules: ['`kyc.status` is worked out: an approved file with a required document that has expired reads `expired`.', 'Documents are flagged 60 days before they expire.'],
    },
    {
      id: 'updateClient', method: 'put', path: '/clients/{id}', service: ['clientsApi.update'], access: 'clients.manage',
      summary: 'Changes the details of a client. The type stays as it is.',
      body: 'ClientInput', validation: CLIENT_FIELDS,
      ok: { status: 200, one: 'Client' },
      rules: [KEPT_TEXT, ...ADDRESS_RULES],
      effects: ['When the name or the identity details change, an approved KYC file goes back to `pending`. The address and the tax details alone do not do that.'],
      audit: 'Client details updated, and “KYC returned to review because identity details changed” when that happens',
    },
    {
      id: 'archiveClient', method: 'post', path: '/clients/{id}/archive', service: ['clientsApi.archive'], access: 'clients.manage',
      summary: 'Archives a client.',
      body: 'ReasonRequest', validation: { reason: REASON },
      errors: { 422: 'Also, with a message and no field, while the client has a matter that is not closed. That includes matters the user may not see.' },
      ok: { status: 200, one: 'Client' },
      audit: 'Client archived',
    },
    {
      id: 'restoreClient', method: 'post', path: '/clients/{id}/restore', service: ['clientsApi.restore'], access: 'clients.manage',
      summary: 'Takes a client out of the archive.',
      ok: { status: 200, one: 'Client' },
      audit: 'Client restored',
    },
    {
      id: 'saveClientKyc', method: 'put', path: '/clients/{id}/kyc', service: ['clientsApi.saveKyc'], access: 'clients.manage',
      summary: 'Saves the risk rating, the screening result and the documents received.',
      body: 'KycInput',
      validation: {
        risk: 'Null or a risk level. A politically exposed person must be `high`.', screening: 'A screening status.',
      },
      ok: { status: 200, one: 'Client' },
      rules: [
        'Document keys that do not belong to this type of client are ignored.',
        'The expiry date of the ID or trade licence comes from the client details, so what is sent for it changes nothing.',
      ],
      effects: ['An approved file goes back to `pending` when the risk or the PEP flag changes, or when something required is now missing.'],
      audit: 'KYC details updated, and “KYC returned to review because the file changed” when that happens',
    },
    {
      id: 'decideClientKyc', method: 'post', path: '/clients/{id}/kyc/decision', service: ['clientsApi.decideKyc'], access: 'kyc.approve',
      summary: 'Approves or rejects the KYC file.',
      body: 'KycDecisionRequest', validation: { decision: '`approved` or `rejected`.', reason: REASON },
      errors: { 422: 'Also, with a message and no field, when `kyc.approval_blockers` is not empty and the decision is `approved`.' },
      ok: { status: 200, one: 'Client' },
      rules: ['Blockers: a required document that is missing or expired, no risk rating, or a screening that is not `clear`.', 'Nothing stops the person who prepared the file from approving it. See the open questions.'],
      audit: 'KYC approved, or KYC rejected',
    },
    {
      id: 'addClientContact', method: 'post', path: '/clients/{id}/contacts', service: ['clientsApi.saveContact'], access: 'clients.manage',
      summary: 'Adds a contact person.',
      body: 'ContactInput', validation: CONTACT_FIELDS,
      ok: { status: 201, one: 'Contact' },
      rules: ['Exactly one contact is the main one. The first contact always is.'],
      audit: 'Contact added',
    },
    {
      id: 'updateClientContact', method: 'put', path: '/clients/{id}/contacts/{contactId}', service: ['clientsApi.saveContact'], access: 'clients.manage',
      summary: 'Changes a contact person.',
      body: 'ContactInput', validation: CONTACT_FIELDS,
      ok: { status: 200, one: 'Contact' },
      rules: ['Making a contact the main one takes that away from the others.', KEPT_TEXT],
      audit: 'Contact updated',
    },
    {
      id: 'removeClientContact', method: 'delete', path: '/clients/{id}/contacts/{contactId}', service: ['clientsApi.removeContact'], access: 'clients.manage',
      summary: 'Removes a contact person.',
      ok: { status: 204 },
      rules: ['An unknown contact of a known client also answers 204.', 'Removing the main contact leaves the client without one. See the open questions.'],
      audit: 'Contact removed',
    },
    {
      id: 'listClientActivity', method: 'get', path: '/clients/{id}/activity', service: ['clientsApi.activity'], access: 'clients.view',
      summary: 'The history of a client and of its matters, newest first.',
      matter: 'Entries about matters the user may not see are left out.',
      ok: { status: 200, list: 'ActivityItem' },
    },
  ],
}
