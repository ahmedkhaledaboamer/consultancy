import { KEPT_TEXT, REASON, REQUIRED, SEARCH } from '../text'
import type { Access, ContractModule } from '../types'

/** A receipt of an office expense and a paper of an employee are uploaded in the same way. */
const UPLOADS: Access[] = ['documents.manage', 'accounting.manage', 'hr.manage']
const OPEN =
  'The matter of the document must be visible to the user. A document marked confidential also needs `documents.view_confidential`, or `documents.manage` together with being its author, working on its matter, or being responsible for its client when it has no matter. Otherwise 403.'
const CHANGE = { 409: 'The matter is closed, or the document is archived.' }
const DETAILS = {
  title: REQUIRED,
  folder_id: 'Empty, or a folder of the same client and matter.',
  category: 'One of the document categories.',
  'contract.parties': 'Contract: required.',
  'contract.starts_on': 'Contract: required, `YYYY-MM-DD`.',
  'contract.ends_on': 'Contract: empty, or a date on or after `starts_on`. Required when there is a notice period.',
  'contract.renewal_notice_days': 'Contract: empty, or 0 to 999.',
  'contract.value': 'Contract: empty, or a decimal string above zero.',
}
const FILE_RULES = 'pdf, png, jpg, jpeg, webp, docx, xlsx or txt; not empty; at most 10 MB.'

export const documents: ContractModule = {
  name: 'documents',
  title: 'Documents and uploads',
  description: 'Files with versions, folders, contract terms and templates. A file is first uploaded in parts and then named by its `upload_id` in the request that uses it.',
  sources: ['src/features/documents/types.ts', 'contract/wire/documents.ts', 'contract/wire/common.ts'],
  operations: [
    {
      id: 'getDocumentSettings', method: 'get', path: '/documents/settings', service: ['documentsApi.settings'], access: { any: ['documents.view', ...UPLOADS] },
      summary: 'What may be uploaded, and how large a part is.',
      ok: { status: 200, one: 'DocumentSettings' },
    },
    {
      id: 'getDocumentFolders', method: 'get', path: '/documents/folders', service: ['documentsApi.folders'], access: 'documents.view',
      summary: 'The folders at one place in the tree, with the number of documents in each.',
      matter: 'A confidential matter the user may not see is not listed. Asking for it answers 404.',
      query: { client: 'A client id. Without it: one folder for each client.', matter: 'A matter id, with `client`.', folder: 'A folder id, with `client`.' },
      errors: { 404: 'The client, matter or folder does not exist, does not belong together or is not visible.' },
      ok: { status: 200, one: 'FolderView' },
    },
    {
      id: 'createDocumentFolder', method: 'post', path: '/documents/folders', service: ['documentsApi.addFolder'], access: 'documents.manage',
      summary: 'Makes a folder under a client or a matter.',
      body: 'FolderInput', validation: { name: 'Required, and not used by another folder at the same place.' },
      errors: { 404: 'The client does not exist, or the matter is not one of its matters or not visible.' },
      ok: { status: 201, one: 'CreatedFolder' },
      audit: null,
    },
    {
      id: 'listDocuments', method: 'get', path: '/documents', service: ['documentsApi.list'], access: 'documents.view',
      summary: 'Documents, with search and filters.',
      matter: 'Documents of matters the user may not see are left out. A confidential document of a visible matter is listed as `restricted: true`, without its title, and never matches a search or a status.',
      query: {
        client: 'A client id.', matter: 'A matter id.', folder: 'A folder id.', search: `${SEARCH} Looks in the reference, title, file name and client.`,
        status: 'DocumentStatus|A document status.', category: 'DocumentCategory|A document category.', show: '`ending`: contracts with an alert. `archived`: archived documents only. Without it: documents that are not archived.',
      },
      ok: { status: 200, page: 'DocumentRow', sort: ['title', 'updated_at', 'client', 'status', 'size'], defaultSort: '-updated_at' },
    },
    {
      id: 'createDocument', method: 'post', path: '/documents', service: ['documentsApi.create'], access: 'documents.manage',
      summary: 'Files an uploaded file as a document.',
      body: 'DocumentInput',
      validation: {
        upload_id: 'Required, a finished upload of this user that nothing has used.', client_id: REQUIRED,
        matter_id: 'Empty, or a visible matter of the client that is not closed.', ...DETAILS,
      },
      ok: { status: 201, one: 'DocumentDetail' },
      effects: ['Uses up the upload.'],
      audit: 'Document {id} added',
    },
    {
      id: 'getDocument', method: 'get', path: '/documents/{id}', service: ['documentsApi.get'], access: 'documents.view', matter: OPEN,
      summary: 'One document with its versions and contract terms.',
      ok: { status: 200, one: 'DocumentDetail' },
      rules: ['`status` reads `expired` once the end date of the contract has passed.', '`alert` starts 30 days before the notice date or the end date.'],
    },
    {
      id: 'updateDocument', method: 'patch', path: '/documents/{id}', service: ['documentsApi.update'], access: 'documents.manage', matter: OPEN,
      summary: 'Changes the details of a document. The client and the matter stay as they are.',
      body: 'DocumentInput', validation: DETAILS, errors: CHANGE,
      ok: { status: 200, one: 'DocumentDetail' },
      rules: [KEPT_TEXT, 'Contract terms are dropped when the category is not `contract`.'],
      audit: 'Document {id} details updated',
    },
    {
      id: 'changeDocumentStatus', method: 'post', path: '/documents/{id}/status', service: ['documentsApi.changeStatus'], access: 'documents.manage', matter: OPEN,
      summary: 'Moves a document to another status.',
      body: 'DocumentStatusRequest', validation: { status: 'One of `allowed_statuses` of the document.' }, errors: CHANGE,
      ok: { status: 200, one: 'DocumentDetail' },
      audit: 'Document {id} status changed',
    },
    {
      id: 'addDocumentVersion', method: 'post', path: '/documents/{id}/versions', service: ['documentsApi.addVersion'], access: 'documents.manage', matter: OPEN,
      summary: 'Adds an uploaded file as the newest version.',
      body: 'DocumentVersionRequest', validation: { upload_id: 'Required, a finished upload of this user that nothing has used.' },
      errors: { 409: 'The document is signed or archived, or its matter is closed.' },
      ok: { status: 201, one: 'DocumentDetail' },
      effects: ['Uses up the upload.', 'The document goes back to `draft`: an approval only covers the file that was approved.'],
      audit: 'Document {id} version {number} uploaded',
    },
    {
      id: 'restoreDocumentVersion', method: 'post', path: '/documents/{id}/versions/{number}/restore', service: ['documentsApi.restoreVersion'], access: 'documents.manage', matter: OPEN,
      summary: 'Makes an older version the newest one, as a copy.',
      errors: { 404: 'Also for the newest version.', 409: 'The document is signed or archived, or its matter is closed.' },
      ok: { status: 201, one: 'DocumentDetail' },
      effects: ['The document goes back to `draft`.'],
      audit: 'Document {id} version {number} restored',
    },
    {
      id: 'downloadDocumentVersion', method: 'get', path: '/documents/{id}/versions/{number}/file', service: ['documentsApi.file'], access: 'documents.view', matter: OPEN,
      summary: 'The file of one version.',
      errors: { 410: 'The file is no longer stored.' },
      ok: { status: 200, file: true },
      rules: ['Private. The client reads it with the session and shows it from memory. See “Files” in the general part.'],
      audit: null,
    },
    {
      id: 'shareDocument', method: 'post', path: '/documents/{id}/share', service: ['documentsApi.share'], access: 'documents.manage', matter: OPEN,
      summary: 'Shares a document with the client, or takes that back.',
      body: 'DocumentShareRequest', errors: CHANGE,
      ok: { status: 200, one: 'DocumentDetail' },
      rules: [
        'The people of the client find it in their portal, in the version that is the newest now. Sharing it again moves that to a later version.',
        'A confidential document, or one of a confidential matter, can be marked as shared and is still not shown to them.',
      ],
      effects: ['Notifies the people of the client that a document is there, without its title. Not when it is not shown to them.'],
      audit: 'Document {id} marked as shared with the client, or no longer shared with the client',
    },
    {
      id: 'archiveDocument', method: 'post', path: '/documents/{id}/archive', service: ['documentsApi.archive'], access: 'documents.manage', matter: OPEN,
      summary: 'Archives a document.',
      body: 'ReasonRequest', validation: { reason: REASON }, errors: CHANGE,
      ok: { status: 200, one: 'DocumentDetail' },
      effects: ['Ends the sharing with the client.'],
      audit: 'Document {id} archived',
    },
    {
      id: 'unarchiveDocument', method: 'post', path: '/documents/{id}/unarchive', service: ['documentsApi.unarchive'], access: 'documents.manage', matter: OPEN,
      summary: 'Takes a document out of the archive.',
      errors: { 409: 'The matter is closed.' },
      ok: { status: 200, one: 'DocumentDetail' },
      audit: 'Document {id} restored from the archive',
    },
    {
      id: 'listDocumentTemplates', method: 'get', path: '/documents/templates', service: ['documentsApi.templates'], access: 'documents.manage',
      summary: 'The templates that a document can be made from.',
      ok: { status: 200, list: 'TemplateSummary' },
      rules: ['Only templates in use. They are changed under Settings.'],
    },
    {
      id: 'previewDocumentTemplate', method: 'post', path: '/documents/templates/{id}/preview', service: ['documentsApi.previewTemplate'], access: 'documents.manage',
      summary: 'Fills a template in without saving it.',
      matter: 'A matter the user may not see counts as not chosen.',
      body: 'TemplateInput',
      errors: { 404: 'Also for a template that is no longer used.' },
      ok: { status: 200, one: 'TemplatePreview' },
      rules: ['`value` of a field is null when something is missing.'],
    },
    {
      id: 'createDocumentFromTemplate', method: 'post', path: '/documents/templates/{id}/documents', service: ['documentsApi.createFromTemplate'], access: 'documents.manage',
      summary: 'Fills a template in and files the result as a Word document.',
      matter: 'The matter must be visible to the user. Otherwise 422 on `matter_id`.',
      body: 'TemplateInput',
      validation: { client_id: REQUIRED, matter_id: 'Required, a visible matter of the client that is not closed.', date: 'Required, `YYYY-MM-DD`.' },
      errors: { 404: 'Also for a template that is no longer used.' },
      ok: { status: 201, one: 'DocumentDetail' },
      audit: 'Document {id} added',
    },
    {
      id: 'startUpload', method: 'post', path: '/uploads', service: ['uploadsApi.start'], access: { any: UPLOADS },
      summary: 'Starts an upload.',
      body: 'UploadRequest', validation: { file: `${FILE_RULES} The key is \`file\`, whatever the field sent.` },
      errors: { 507: 'There is no room left.' },
      ok: { status: 201, one: 'Upload' },
      audit: null,
    },
    {
      id: 'sendUploadPart', method: 'put', path: '/uploads/{id}', service: ['uploadsApi.sendPart'], access: { any: UPLOADS },
      summary: 'Sends the next part of a file.',
      matter: 'Only the user who started the upload. Anybody else gets 404.',
      query: { offset: 'Required. The number of bytes sent before this part.' },
      body: 'binary',
      validation: { file: 'With the last part: the first bytes must match the type that the name claims. The upload is discarded otherwise.' },
      errors: { 507: 'There is no room left.' },
      ok: { status: 200, one: 'Upload' },
      rules: ['A part that does not start at `received` is ignored. The answer says where to go on, so a broken upload can continue.', 'The upload is finished when `received` equals `size`.'],
    },
    {
      id: 'cancelUpload', neverMissing: true, method: 'delete', path: '/uploads/{id}', service: ['uploadsApi.cancel'], access: { any: UPLOADS },
      summary: 'Drops an upload that nothing uses.',
      ok: { status: 204 },
      rules: ['An unknown upload also answers 204.'],
    },
  ],
}
