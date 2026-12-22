import { useAuth } from './AuthContext'
import React, { createContext, useContext, useState } from 'react'

// Keep the latest report in memory for the signed-in session only.
const ScanContext = createContext(null)
export const useScan = () => useContext(ScanContext)

export function ScanProvider({ children }) {
  const { farmer } = useAuth()
  const field = farmer.active_farm_id || 'original'
  const [reports, setReports] = useState({})
  const setLatest = report => setReports(previous => ({ ...previous, [field]: report }))
  return <ScanContext.Provider value={{ latest: reports[field], setLatest }}>{children}</ScanContext.Provider>
}
