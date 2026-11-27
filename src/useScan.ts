import { useEffect, useRef, useState } from 'react'
import type { ScanRequest, ScanResponse } from './core/types'

export function useScan(request: Omit<ScanRequest, 'id'>, onScan: (response: ScanResponse) => void) {
  const [snapshot, setSnapshot] = useState<{ request: typeof request; response: ScanResponse }>()
  const job = useRef(0)
  const callback = useRef(onScan)
  useEffect(() => { callback.current = onScan }, [onScan])

  useEffect(() => {
    if (!request.text) {
      setSnapshot(undefined)
      return
    }
    const id = ++job.current
    let worker: Worker | undefined
    let active = true
    const complete = (response: ScanResponse) => {
      if (!active || response.id !== id) return
      active = false
      worker?.terminate()
      setSnapshot({ request, response })
      callback.current(response)
    }
    const timer = window.setTimeout(() => {
      try {
        worker = new Worker(new URL('./core/scan.worker.ts', import.meta.url), { type: 'module' })
        worker.onmessage = (event: MessageEvent<ScanResponse>) => complete(event.data)
        worker.onerror = (event) => {
          event.preventDefault()
          complete({ id, error: 'The local scanner could not start. Reload the page and try again.' })
        }
        worker.postMessage({ ...request, id })
      } catch {
        complete({ id, error: 'The local scanner could not start. Reload the page and try again.' })
      }
    }, 200)
    return () => {
      active = false
      window.clearTimeout(timer)
      worker?.terminate()
    }
  }, [request])

  const response = snapshot?.request === request ? snapshot.response : undefined
  return {
    result: response && 'result' in response ? response.result : undefined,
    error: response && 'error' in response ? response.error : undefined,
    pending: Boolean(request.text && !response),
  }
}
