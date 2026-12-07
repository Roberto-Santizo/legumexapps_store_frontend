import { Toaster } from 'sonner'
import AppRouter from '@/shared/router/AppRouter'
import { useTranslation } from 'react-i18next'
import { ConfirmProvider } from '@/shared/component/confirmDialog.component'

function App() {
  const { t } = useTranslation()
  return (
    <ConfirmProvider>
      <Toaster position="top-center" containerAriaLabel={t('common.notifications')} closeButton duration={7000} toastOptions={{ closeButtonAriaLabel: t('common.close') }} />
      <AppRouter />
    </ConfirmProvider>
  )
}

export default App
