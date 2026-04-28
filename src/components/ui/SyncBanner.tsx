'use client'

interface Props {
  pendingCount: number
  isSyncing: boolean
  isOnline: boolean
  onSync: () => void
}

export default function SyncBanner({ pendingCount, isSyncing, isOnline, onSync }: Props) {
  if (pendingCount === 0 && isOnline) return null

  const label = pendingCount === 1
    ? '1 фото ожидает синхронизации'
    : `${pendingCount} фото ожидают синхронизации`

  return (
    <div
      className={`px-4 py-2 flex items-center justify-between text-sm ${
        !isOnline
          ? 'bg-orange-500 text-white'
          : 'bg-yellow-400 text-yellow-900'
      }`}
    >
      <span>
        {!isOnline ? `Нет сети — ${label}` : label}
      </span>
      {isOnline && (
        <button
          onClick={onSync}
          disabled={isSyncing}
          className="ml-4 font-medium underline underline-offset-2 disabled:opacity-60"
        >
          {isSyncing ? 'Синхронизация...' : 'Синхронизировать'}
        </button>
      )}
    </div>
  )
}
