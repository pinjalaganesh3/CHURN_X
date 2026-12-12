import { useCallback, useEffect, useState } from 'react'

export function useApi<T>(loader: () => Promise<T>, dependencies: unknown[] = []) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const execute = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setData(await loader())
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to load data.')
    } finally {
      setLoading(false)
    }
  }, dependencies)

  useEffect(() => { void execute() }, [execute])
  return { data, error, loading, reload: execute, setData }
}
