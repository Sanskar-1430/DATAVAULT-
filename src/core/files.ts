import { maxDocumentBytes, type Format } from './types'

export async function readDocumentFile(file: File): Promise<{ text: string; format: Format }> {
  const format = file.name.match(/\.(txt|csv)$/i)?.[1].toLowerCase() as Format | undefined
  if (!format) throw new Error('Choose a TXT or CSV file.')
  if (file.size > maxDocumentBytes) throw new Error('Choose a file under 1 MiB.')

  let text: string
  try {
    text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(await file.arrayBuffer())
  } catch {
    throw new Error('Save the file as UTF-8 and try again.')
  }
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(text)) {
    throw new Error('This file contains binary or unsupported control characters.')
  }
  return { text, format }
}
