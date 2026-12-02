import { useEffect, useState } from 'react'
import { isPreviewMode } from '../lib/mlApi'
import { suggestCategory } from '../services/categorizer'

const DEBOUNCE_MS = 600
const MIN_NOTE_LENGTH = 3

/** Debounced, non-blocking category prediction for a transaction note. */
export default function useCategorySuggestion({
  note,
  amount,
  type = 'expense',
  enabled = true,
}) {
  const [suggestion, setSuggestion] = useState(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    const cleanNote = note?.trim() || ''
    if (!enabled || isPreviewMode() || cleanNote.length < MIN_NOTE_LENGTH) {
      setSuggestion(null)
      setLoading(false)
      return undefined
    }

    let active = true
    const controller = new AbortController()
    setSuggestion(null)

    const timer = window.setTimeout(async () => {
      setLoading(true)
      try {
        const result = await suggestCategory({
          note: cleanNote,
          amount,
          type,
          signal: controller.signal,
        })
        if (active) setSuggestion(result.data)
      } catch {
        // A suggestion is optional; the category field stays fully manual.
        if (active) setSuggestion(null)
      } finally {
        if (active) setLoading(false)
      }
    }, DEBOUNCE_MS)

    return () => {
      active = false
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [note, amount, type, enabled])

  return { suggestion, loading }
}
