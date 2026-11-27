import { analyzeDocument, DocumentError } from './analyze'
import type { ScanRequest, ScanResponse } from './types'

self.onmessage = ({ data }: MessageEvent<ScanRequest>) => {
  let response: ScanResponse
  try {
    response = { id: data.id, result: analyzeDocument(data) }
  } catch (error) {
    response = {
      id: data.id,
      error: error instanceof DocumentError ? error.message : 'Local processing failed. Clear the workspace and try a smaller document.',
    }
  }
  self.postMessage(response)
}
