import { REQUIRED, SEARCH } from '../text'
import type { ContractModule } from '../types'

const LOG = '(settings history)'
const USER = {
  name_en: REQUIRED, name_ar: REQUIRED, title_en: REQUIRED, title_ar: REQUIRED, email: 'Required, an email address that no other account uses.',
}
const TEMPLATE = {
  name_en: REQUIRED, name_ar: REQUIRED, description_en: REQUIRED, description_ar: REQUIRED, category: '`contract`, `correspondence` or `other`.', language: '`en` or `ar`.',
  title: 'Required. Only fields from the list may stand between double braces.', text: 'The same. An empty line separates paragraphs.',
}

export const settings: ContractModule = {
  name: 'settings',
  title: 'Settings and administration',
  description: 'Accounts, what each role may do, tax rates, e-invoicing, document templates and the details of the firm. Every change is written to a history that nobody can edit.',
  sources: ['src/features/settings/types.ts', 'src/lib/permissions.ts', 'src/lib/types.ts', 'contract/wire/settings.ts'],
  operations: [
    {
      id: 'listUsers', method: 'get', path: '/settings/users', service: ['settingsApi.users'], access: 'settings.view',
      summary: 'Accounts of staff and of clients, with search and filters.',
      query: { search: `${SEARCH} Looks in the names, the email and the client.`, role: 'Role|A role.', status: 'UserStatus|`active`, `invited` or `disabled`.' },
      ok: { status: 200, page: 'UserAccount', sort: ['name', 'email', 'role', 'status'], defaultSort: 'role' },
    },
    {
      id: 'inviteUser', method: 'post', path: '/settings/users', service: ['settingsApi.inviteUser'], access: 'settings.manage',
      summary: 'Adds an account.',
      body: 'UserInput', validation: { ...USER, role: 'One of the roles.', client_id: 'Client role: required, a client.' },
      ok: { status: 201, one: 'UserAccount' },
      rules: ['The account is `invited` until the person signs in for the first time.', 'The mock sends no email, and the person signs in with the demo password. The backend has to send a link to choose one.'],
      audit: `{name} invited as {role} ${LOG}`,
    },
    {
      id: 'updateUser', method: 'put', path: '/settings/users/{id}', service: ['settingsApi.updateUser'], access: 'settings.manage',
      summary: 'Changes the name, the title, the email or the role of an account.',
      body: 'UserInput',
      validation: { ...USER, role: 'One of the roles. An account of staff never becomes one of a client, or the other way round.', client_id: 'Client role: the client stays the same.' },
      errors: { 409: 'A new role for oneself, or for the last active administrator.' },
      ok: { status: 200, one: 'UserAccount' },
      effects: ['A new role counts from the next request of the person.'],
      audit: `Details of {name} updated, or Role of {name} changed from {role} to {role} ${LOG}`,
    },
    {
      id: 'deactivateUser', method: 'post', path: '/settings/users/{id}/deactivate', service: ['settingsApi.setUserActive'], access: 'settings.manage',
      summary: 'Closes an account. Nothing is deleted.',
      errors: { 409: 'Oneself, the last active administrator, or an account that is deactivated already.' },
      ok: { status: 200, one: 'UserAccount' },
      rules: ['Open matters and tasks stay with the person. `open_work` counts them, so somebody can hand them over.'],
      effects: ['The next request of the person answers 401, and they cannot sign in again.', 'They disappear from the lists of people to choose from.'],
      audit: `{name} deactivated ${LOG}`,
    },
    {
      id: 'activateUser', method: 'post', path: '/settings/users/{id}/activate', service: ['settingsApi.setUserActive'], access: 'settings.manage',
      summary: 'Opens a deactivated account again.',
      errors: { 409: 'The account is not deactivated.' },
      ok: { status: 200, one: 'UserAccount' },
      audit: `{name} activated again ${LOG}`,
    },
    {
      id: 'getRoles', method: 'get', path: '/settings/roles', service: ['settingsApi.roles'], access: 'settings.view',
      summary: 'What each role may do, and which of it cannot be changed.',
      ok: { status: 200, one: 'PermissionMatrix' },
      rules: [
        '`locked` says why a box is fixed: everything of the client role, `portal.view`, `dashboard.view`, `settings.*`, `hr.salaries` and `payroll.*`, and `deadlines.verify` and `time.record` for everybody but partners and consultants.',
        '`changed_roles` are the roles that differ from the default.',
      ],
    },
    {
      id: 'updateRole', method: 'put', path: '/settings/roles/{role}', service: ['settingsApi.updateRole'], access: 'settings.manage',
      summary: 'Sets the permissions of a role.',
      params: { role: 'One of the roles.' },
      body: 'RolePermissionsRequest',
      validation: { permissions: 'Known permissions only. A locked one stays as it is. A permission to change something also needs the one to see it.' },
      errors: { 404: 'There is no such role.' },
      ok: { status: 200, one: 'PermissionMatrix' },
      effects: ['Counts from the next request of everybody with the role.'],
      audit: `Permissions of {role}: {changes} ${LOG}`,
    },
    {
      id: 'listTaxRates', method: 'get', path: '/settings/tax-rates', service: ['settingsApi.taxRates'], access: 'settings.view',
      summary: 'The tax categories with their past, present and planned rates.',
      ok: { status: 200, list: 'TaxCategoryRates' },
    },
    {
      id: 'addTaxRate', method: 'post', path: '/settings/tax-rates', service: ['settingsApi.addTaxRate'], access: 'settings.manage',
      summary: 'Plans a new rate for a tax category.',
      body: 'TaxRateInput',
      validation: {
        category: 'A tax category that is not zero by what it means.', rate: 'A percentage from 0 to 100 with up to 2 decimals, other than the one that applies on that day already.',
        effective_from: 'Required, tomorrow or later, and not the first day of another rate of the category.',
      },
      ok: { status: 201, list: 'TaxCategoryRates' },
      rules: ['A rate never reaches back, so nothing that was invoiced can change.', 'A draft invoice with an older rate has to be saved again before it can be issued.'],
      audit: `{category}: {rate}% from {date} ${LOG}`,
    },
    {
      id: 'removeTaxRate', method: 'delete', path: '/settings/tax-rates/{id}', service: ['settingsApi.removeTaxRate'], access: 'settings.manage',
      summary: 'Drops a planned rate.',
      errors: { 409: 'The rate has started.' },
      ok: { status: 204 },
      audit: `Planned rate of {rate}% from {date} removed ${LOG}`,
    },
    {
      id: 'listSettingsTemplates', method: 'get', path: '/settings/templates', service: ['settingsApi.templates'], access: 'settings.view',
      summary: 'All document templates, also those that are no longer used.',
      ok: { status: 200, list: 'TemplateItem', meta: 'TemplateListMeta' },
    },
    {
      id: 'createSettingsTemplate', method: 'post', path: '/settings/templates', service: ['settingsApi.createTemplate'], access: 'settings.manage',
      summary: 'Adds a document template.',
      body: 'TemplateEditInput', validation: TEMPLATE,
      ok: { status: 201, one: 'TemplateDetail' },
      audit: `Template added: {name} ${LOG}`,
    },
    {
      id: 'getSettingsTemplate', method: 'get', path: '/settings/templates/{id}', service: ['settingsApi.template'], access: 'settings.view',
      summary: 'One template with its text.',
      ok: { status: 200, one: 'TemplateDetail' },
    },
    {
      id: 'updateSettingsTemplate', method: 'put', path: '/settings/templates/{id}', service: ['settingsApi.updateTemplate'], access: 'settings.manage',
      summary: 'Changes a document template.',
      body: 'TemplateEditInput', validation: TEMPLATE,
      ok: { status: 200, one: 'TemplateDetail' },
      rules: ['Documents that were made from it before stay as they are.', 'The earlier text is not kept.'],
      audit: `Template changed: {name} ${LOG}`,
    },
    {
      id: 'changeTemplateStatus', method: 'post', path: '/settings/templates/{id}/status', service: ['settingsApi.setTemplateActive'], access: 'settings.manage',
      summary: 'Takes a template out of use, or puts it back.',
      body: 'TemplateStatusRequest', validation: { active: 'Required, true or false.' },
      ok: { status: 200, one: 'TemplateDetail' },
      effects: ['A template that is not used disappears from the documents section.'],
      audit: `Template retired: {name}, or Template in use again: {name} ${LOG}`,
    },
    {
      id: 'getFirmSettings', method: 'get', path: '/settings/firm', service: ['settingsApi.firm'], access: 'settings.view',
      summary: 'The details of the firm that are printed on documents.',
      ok: { status: 200, one: 'FirmSettings' },
      rules: ['`placeholders` names the fields that still hold a stand-in of the demo. Printed documents say so until none is left.'],
    },
    {
      id: 'updateFirmSettings', method: 'put', path: '/settings/firm', service: ['settingsApi.updateFirm'], access: 'settings.manage',
      summary: 'Changes the details of the firm.',
      body: 'FirmInput',
      validation: {
        name_en: REQUIRED, name_ar: REQUIRED, address_en: 'Required. Building, office and street.', address_ar: 'The same.', city_en: REQUIRED, city_ar: REQUIRED,
        emirate: 'Required, one of the seven emirates.', trn: 'Required, 15 digits.', licence: REQUIRED,
        phone: 'Required, 7 to 20 digits, spaces, brackets or hyphens, with an optional leading `+`.', email: 'Required, an email address.',
        bank_name_en: REQUIRED, bank_name_ar: REQUIRED, account_name_en: REQUIRED, account_name_ar: REQUIRED,
        iban: 'Required, an IBAN of the UAE with the right check digits.', swift: 'Required, 8 or 11 characters, as in ISO 9362.',
      },
      ok: { status: 200, one: 'FirmSettings' },
      rules: [
        'A stand-in may stay as it is while the other details are filled in.', 'Invoices and credit notes that are already issued keep the details that are stored with them.',
        'The history names the changed fields, never their values.',
      ],
      audit: `Firm details changed: {fields} ${LOG}`,
    },
    {
      id: 'getEInvoicingSettings', method: 'get', path: '/settings/e-invoicing', service: ['settingsApi.eInvoicing'], access: 'settings.view',
      summary: 'The provider of the firm, its number on the network, the start date and the time limit for sending.',
      ok: { status: 200, one: 'EInvoicingSettings' },
      rules: [
        '`official_dates` are the days that the Ministry of Finance has published, by yearly revenue: `large` from AED 50 million on. They belong to the server, because they have changed before.',
        'The days for sending are a setting, because a tax adviser has to confirm how the time limit applies to the firm.',
      ],
    },
    {
      id: 'updateEInvoicingSettings', method: 'put', path: '/settings/e-invoicing', service: ['settingsApi.updateEInvoicing'], access: 'settings.manage',
      summary: 'Changes the settings for e-invoices.',
      body: 'EInvoicingInput',
      validation: {
        provider: 'Required with a start date, and as long as anything that was issued needs an e-invoice.', participant_id: 'Empty or 10 digits. Required like the provider.',
        starts_on: 'Empty, or a day. A new day is today or later.', send_within_days: '1 to 99.',
      },
      ok: { status: 200, one: 'EInvoicingSettings' },
      rules: ['It only keeps the details. No connection is made with them.', 'What was issued before keeps its status: a new start date counts for what is issued from then on.', 'The history names the changed fields, never their values.'],
      audit: `Changed: {fields} ${LOG}`,
    },
    {
      id: 'listSettingsActivity', method: 'get', path: '/settings/activity', service: ['settingsApi.activity'], access: 'settings.view',
      summary: 'Who changed what in the settings, newest first.',
      query: { area: 'SettingsArea|One area. Without it: everything.' },
      ok: { status: 200, list: 'ActivityItem' },
    },
  ],
}
