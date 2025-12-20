import { useTranslation } from 'react-i18next'
import type { UserMediaError } from './useUserMedia'

export function useDeviceErrorMessage() {
	const { t } = useTranslation('errors')

	return (error: UserMediaError): string => {
		return t(`devices.${error}`)
	}
}
