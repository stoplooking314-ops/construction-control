import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'ru.mr.construction',
  appName: 'MR Отдел стандартов',
  webDir: 'out',
  server: {
    androidScheme: 'https',
    iosScheme: 'https',
    hostname: 'app.mr.local',
  },
  plugins: {
    CapacitorHttp: {
      enabled: true,
    },
  },
}

export default config
