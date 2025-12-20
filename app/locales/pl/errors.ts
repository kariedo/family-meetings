export default {
	connection: {
		timeout: 'Przekroczono limit czasu połączenia',
		authError: 'Błąd uwierzytelniania',
		tooManyAttempts: 'Zbyt wiele prób',
		failed: 'Połączenie nie powiodło się',
	},
	permissions: {
		micDenied: 'Odmówiono dostępu do mikrofonu',
		cameraDenied: 'Odmówiono dostępu do kamery',
		bothDenied: 'Odmówiono dostępu do mikrofonu i kamery',
		enableAndReload: 'Włącz uprawnienie i odśwież stronę, aby dołączyć',
	},
	devices: {
		NotAllowedError: 'Odmowa dostępu. Przyznaj uprawnienie i odśwież stronę.',
		NotFoundError: 'Nie znaleziono urządzenia.',
		NotReadableError: 'Urządzenie jest już w użyciu.',
		OverconstrainedError: 'Nie znaleziono urządzenia spełniającego wymagania.',
		DevicesExhaustedError:
			'Wszystkie urządzenia nie mogły zostać zainicjowane.',
		UnknownError: 'Wystąpił nieznany błąd.',
	},
} as const
