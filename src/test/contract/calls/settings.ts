import { addDays, today } from '@/mocks/db/clock'
import { as, send } from '../harness'

const person = {
  name_en: 'Sample Colleague', name_ar: 'زميل تجريبي', title_en: 'Legal Consultant', title_ar: 'مستشار قانوني', email: 'colleague@office.example', role: 'consultant', client_id: '',
}
const template = {
  name_en: 'Sample letter', name_ar: 'خطاب تجريبي', description_en: 'A short letter', description_ar: 'خطاب قصير', category: 'correspondence', language: 'en',
  title: 'Letter to {{client_name}}', text: 'Dear {{client_name}},\n\nThank you for your trust.\n\n{{firm_name}}',
}

export default async function settings() {
  as('admin')
  await send('listUsers', { query: { search: 'layla', role: 'consultant', status: 'active', sort: 'name' } })
  await send('listUsers', { query: { per_page: 100 } })
  const { id } = await send<{ id: string }>('inviteUser', { body: person })
  const at = { path: { id } }
  await send('inviteUser', { body: { ...person, email: 'office@sample.example', role: 'client', client_id: 'CL-1006' } })
  await send('updateUser', { ...at, body: { ...person, role: 'accountant' } })
  await send('updateUser', { ...at, body: { ...person, role: 'client', client_id: 'CL-1006' }, status: 422 })
  await send('updateUser', { path: { id: 'usr_001' }, body: { ...person, email: 'admin@apexaora.example', role: 'partner' }, status: 409 })
  await send('activateUser', { ...at, status: 409 })
  await send('deactivateUser', at)
  await send('deactivateUser', { ...at, status: 409 })
  await send('activateUser', at)

  const matrix = await send<{ groups: { permissions: { key: string; cells: { role: string; granted: boolean }[] }[] }[] }>('getRoles')
  const granted = matrix.groups.flatMap((group) => group.permissions).filter((row) => row.cells.find((cell) => cell.role === 'consultant')!.granted).map((row) => row.key)
  await send('updateRole', { path: { role: 'consultant' }, body: { permissions: [...granted, 'billing.view'] } })
  await send('updateRole', { path: { role: 'consultant' }, body: { permissions: [...granted, 'settings.view'] }, status: 422 })
  await send('updateRole', { path: { role: 'consultant' }, body: { permissions: granted } })

  await send('listTaxRates')
  const from = addDays(today(), 40)
  const rates = await send<{ code: string; rates: { id: string; effective_from: string }[] }[]>('addTaxRate', { body: { category: 'standard', rate: '7.50', effective_from: from } })
  await send('addTaxRate', { body: { category: 'zero', rate: '7.50', effective_from: from }, status: 422 })
  await send('removeTaxRate', { path: { id: 'TAX-001' }, status: 409 })
  await send('removeTaxRate', { path: { id: rates.flatMap((row) => row.rates).find((row) => row.effective_from === from)!.id } })

  await send('listSettingsTemplates')
  const made = await send<{ id: string }>('createSettingsTemplate', { body: template })
  await send('updateSettingsTemplate', { path: { id: made.id }, body: { ...template, title: 'Letter' } })
  await send('updateSettingsTemplate', { path: { id: made.id }, body: { ...template, text: 'Dear {{somebody}}' }, status: 422 })
  await send('getSettingsTemplate', { path: { id: 'nda-en' } })
  await send('changeTemplateStatus', { path: { id: made.id }, body: { active: false } })
  await send('previewDocumentTemplate', { path: { id: made.id }, body: { client_id: '', matter_id: '', date: '' }, status: 404 })
  await send('changeTemplateStatus', { path: { id: made.id }, body: {}, status: 422 })

  const firm = await send<{
    name: Text; address: Text; city: Text; emirate: string; trn: string; licence: string; phone: string; email: string; bank: { name: Text; account_name: Text; iban: string; swift: string }
  }>('getFirmSettings')
  await send('updateFirmSettings', {
    body: {
      name_en: firm.name.en, name_ar: firm.name.ar, address_en: firm.address.en, address_ar: firm.address.ar, city_en: firm.city.en, city_ar: firm.city.ar,
      emirate: firm.emirate, trn: '100999999900003', licence: firm.licence, phone: firm.phone, email: firm.email, bank_name_en: firm.bank.name.en, bank_name_ar: firm.bank.name.ar, account_name_en: firm.bank.account_name.en,
      account_name_ar: firm.bank.account_name.ar, iban: firm.bank.iban, swift: firm.bank.swift,
    },
  })
  const eInvoicing = { provider: 'Sample Provider', participant_id: '1009999999', starts_on: addDays(today(), 30), send_within_days: '14' }
  await send('updateEInvoicingSettings', { body: { ...eInvoicing, provider: '' }, status: 422 })
  await send('updateEInvoicingSettings', { body: eInvoicing })
  await send('getEInvoicingSettings')
  await send('updateEInvoicingSettings', { body: { ...eInvoicing, starts_on: '' } })
  await send('listSettingsActivity', { query: { area: 'e_invoicing' } })
  await send('listSettingsActivity')
}

interface Text { en: string; ar: string }
