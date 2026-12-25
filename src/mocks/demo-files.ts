import type { DbDocument, DbDocumentVersion } from './db/types-work'

// Draws the files of the demo documents when somebody opens one, so none have to be shipped.

const encoder = new TextEncoder()

/** The built-in PDF fonts have no Arabic letters, so demo PDFs are in English. */
const pdfText = (text: string) =>
  text.replace(/[’‘]/g, "'").replace(/[–—]/g, '-').replace(/[^\x20-\x7e]/g, '').replace(/[\\()]/g, '\\$&')

function wrap(text: string, width: number): string[] {
  const lines = ['']
  for (const word of text.split(' ')) {
    if (`${lines.at(-1)} ${word}`.length > width) lines.push(word)
    else lines[lines.length - 1] = `${lines.at(-1)} ${word}`.trim()
  }
  return lines
}

export function makePdf(title: string, paragraphs: string[]): Blob {
  const rows = paragraphs.flatMap((paragraph) => [...wrap(paragraph, 88), ''])
  const content = [
    'BT', '/F2 18 Tf', '56 770 Td', `(${pdfText(title)}) Tj`, '/F1 11 Tf', '0 -34 Td', '16 TL',
    ...rows.slice(0, 42).map((row) => `(${pdfText(row)}) Tj T*`), 'ET',
  ].join('\n')
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>',
  ]
  let file = '%PDF-1.4\n'
  const offsets = objects.map((object, i) => {
    const offset = file.length
    file += `${i + 1} 0 obj\n${object}\nendobj\n`
    return offset
  })
  const start = file.length
  file += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  file += offsets.map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')
  file += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`
  return new Blob([file], { type: 'application/pdf' })
}

function crc32(bytes: Uint8Array): number {
  let crc = ~0
  for (const byte of bytes) {
    crc ^= byte
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
  }
  return ~crc >>> 0
}

/** A zip archive without compression, which is all a Word file needs. */
function zip(files: [string, string][], type: string): Blob {
  const parts: Uint8Array<ArrayBuffer>[] = []
  const directory: Uint8Array<ArrayBuffer>[] = []
  let offset = 0
  const header = (signature: number[], fields: [number, 2 | 4][]) => {
    const bytes = new Uint8Array(4 + fields.reduce((total, [, size]) => total + size, 0))
    bytes.set(signature)
    const view = new DataView(bytes.buffer)
    let at = 4
    for (const [value, size] of fields) {
      if (size === 2) view.setUint16(at, value, true)
      else view.setUint32(at, value, true)
      at += size
    }
    return bytes
  }
  for (const [name, text] of files) {
    const [nameBytes, data] = [encoder.encode(name), encoder.encode(text)]
    // version, UTF-8 names, stored, time, date (1 January 2026), checksum, sizes, name length, extra length
    const common: [number, 2 | 4][] = [
      [20, 2], [0x800, 2], [0, 2], [0, 2], [0x5c21, 2], [crc32(data), 4], [data.length, 4], [data.length, 4], [nameBytes.length, 2], [0, 2],
    ]
    const local = header([0x50, 0x4b, 3, 4], common)
    parts.push(local, nameBytes, data)
    directory.push(header([0x50, 0x4b, 1, 2], [[20, 2], ...common, [0, 2], [0, 2], [0, 2], [0, 4], [offset, 4]]), nameBytes)
    offset += local.length + nameBytes.length + data.length
  }
  const size = directory.reduce((total, part) => total + part.length, 0)
  const end = header([0x50, 0x4b, 5, 6], [[0, 2], [0, 2], [files.length, 2], [files.length, 2], [size, 4], [offset, 4], [0, 2]])
  return new Blob([...parts, ...directory, end], { type })
}

export const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
const escapeXml = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')

export function makeDocx(title: string, paragraphs: string[]): Blob {
  const paragraph = (text: string, size: number, bold: boolean) => {
    const arabic = /[\u0600-\u06ff]/.test(text)
    const run = `${bold ? '<w:b/><w:bCs/>' : ''}<w:sz w:val="${size}"/><w:szCs w:val="${size}"/>${arabic ? '<w:rtl/>' : ''}`
    return `<w:p><w:pPr>${arabic ? '<w:bidi/>' : ''}<w:spacing w:after="160"/></w:pPr><w:r><w:rPr>${run}</w:rPr><w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r></w:p>`
  }
  const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
  const packages = 'http://schemas.openxmlformats.org/package/2006'
  const office = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
  return zip(
    [
      ['[Content_Types].xml', `${xml}<Types xmlns="${packages}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${DOCX}.main+xml"/></Types>`],
      ['_rels/.rels', `${xml}<Relationships xmlns="${packages}/relationships"><Relationship Id="rId1" Type="${office}/officeDocument" Target="word/document.xml"/></Relationships>`],
      ['word/document.xml', `${xml}<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${paragraph(title, 32, true)}${paragraphs.map((text) => paragraph(text, 22, false)).join('')}</w:body></w:document>`],
    ],
    DOCX,
  )
}

async function makePng(title: string, note: string): Promise<Blob> {
  const canvas = document.createElement('canvas')
  canvas.width = 1200
  canvas.height = 800
  const context = canvas.getContext('2d')
  if (!context) return new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], { type: 'image/png' })
  context.fillStyle = '#eef1f5'
  context.fillRect(0, 0, 1200, 800)
  context.strokeStyle = '#8490a3'
  context.lineWidth = 3
  context.strokeRect(60, 60, 1080, 680)
  context.fillStyle = '#1b3356'
  context.textAlign = 'center'
  context.font = '600 44px sans-serif'
  context.fillText(title, 600, 380, 1000)
  context.fillStyle = '#546178'
  context.font = '28px sans-serif'
  context.fillText(note, 600, 440, 1000)
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob ?? new Blob([], { type: 'image/png' })), 'image/png'))
}

export async function drawFile(document: DbDocument, version: DbDocumentVersion): Promise<Blob> {
  const note = `Demo file. ${document.id}, version ${version.number}.`
  if (version.mime.startsWith('image/')) return makePng(document.title.en, note)
  const paragraphs = document.body ?? [
    note,
    'This file was drawn by the demo and holds no real information. Every name, number and date in it is fictional.',
    'Upload your own PDF or image to see how a real file is shown.',
  ]
  return version.mime === 'application/pdf' ? makePdf(document.title.en, paragraphs) : makeDocx(document.title.en, paragraphs)
}
