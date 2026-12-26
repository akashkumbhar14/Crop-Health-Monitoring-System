import { useRef, useState } from 'react'
import { getImagery, updateField } from '../../services/api'

export default function useFieldRequests(farm, onChange) {
  const pending = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [overlay, setOverlay] = useState(null)

  async function run(request) {
    if (pending.current) return false
    pending.current = true
    setBusy(true)
    setError('')
    try {
      await request()
      return true
    } catch (e) {
      setError({
        409: 'Reopen My Farms.',
        422: 'Check the corners and field size.',
        423: 'Satellite check in progress. Try again shortly.',
        503: 'Satellite checks are disabled.',
      }[e.status] || 'Request failed. Try again.')
      return false
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  function imagery(center, vegetation) {
    return run(async () => {
      const result = await getImagery(farm.id, center, vegetation)
      setOverlay({ ...result, center, vegetation })
    })
  }

  function submit(boundary = null) {
    return run(async () => {
      const updated = await updateField(farm.id, boundary)
      await onChange(updated)
    })
  }

  return { busy, setBusy, error, setError, overlay, setOverlay, imagery, submit }
}
