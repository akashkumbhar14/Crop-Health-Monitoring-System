import React, { createContext, useContext, useState } from 'react'

// Keep the latest report in memory for the signed-in session only.
const ScanContext = createContext(null)
export const useScan = () => useContext(ScanContext)

export function ScanProvider({ children }) {
  const [latest, setLatest] = useState(null)
  return <ScanContext.Provider value={{ latest, setLatest }}>{children}</ScanContext.Provider>
}
