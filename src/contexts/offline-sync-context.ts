import { createContext, useContext } from 'react'

export interface SyncState {
  isOnline: boolean
  pendingCount: number
  isSyncing: boolean
  triggerSync: () => Promise<void>
  refreshCount: () => Promise<void>
}

export const OfflineSyncContext = createContext<SyncState | null>(null)

export function useOfflineSyncContext(): SyncState | null {
  return useContext(OfflineSyncContext)
}
