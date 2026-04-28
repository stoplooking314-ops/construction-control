'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { useOfflineSync } from '@/hooks/useOfflineSync'
import { OfflineSyncContext } from '@/contexts/offline-sync-context'
import SyncBanner from './SyncBanner'
import type { Profile } from '@/types'

interface Props {
  profile: Profile | null
  children: React.ReactNode
}

export default function AppShell({ profile, children }: Props) {
  const router = useRouter()
  const supabase = createClient()
  const sync = useOfflineSync()

  async function handleLogout() {
    await supabase.auth.signOut()
    router.push('/login')
    router.refresh()
  }

  return (
    <OfflineSyncContext.Provider value={sync}>
      <div className="min-h-screen bg-gray-50 flex flex-col">
        <header className="bg-white border-b border-gray-200 px-4 h-14 flex items-center justify-between sticky top-0 z-10">
          <Link href="/dashboard" className="font-semibold text-gray-900 text-sm">
            MR Отдел стандартов
          </Link>
          <div className="flex items-center gap-4">
            <span className="text-sm text-gray-500 hidden sm:block">
              {profile?.full_name || profile?.role}
            </span>
            <button
              onClick={handleLogout}
              className="text-sm text-gray-500 hover:text-gray-700 transition-colors"
            >
              Выйти
            </button>
          </div>
        </header>
        <SyncBanner
          pendingCount={sync.pendingCount}
          isSyncing={sync.isSyncing}
          isOnline={sync.isOnline}
          onSync={sync.triggerSync}
        />
        <main className="flex-1">
          {children}
        </main>
      </div>
    </OfflineSyncContext.Provider>
  )
}
