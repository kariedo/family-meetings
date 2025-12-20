// Ukrainian translations
export default {
	connection: {
		timeout: "Час очікування з'єднання вичерпано",
		authError: 'Помилка автентифікації',
		tooManyAttempts: 'Забагато спроб',
		failed: "Не вдалося встановити з'єднання",
	},
	permissions: {
		micDenied: 'Доступ до мікрофона заборонено',
		cameraDenied: 'Доступ до камери заборонено',
		bothDenied: 'Доступ до мікрофона та камери заборонено',
		enableAndReload:
			'Увімкніть дозвіл і перезавантажте сторінку, щоб приєднатися',
	},
	devices: {
		NotAllowedError:
			'Дозвіл відхилено. Надайте дозвіл і перезавантажте сторінку для увімкнення.',
		NotFoundError: 'Пристрій не знайдено.',
		NotReadableError: 'Пристрій вже використовується.',
		OverconstrainedError: 'Не знайдено пристрою, що відповідає вимогам.',
		DevicesExhaustedError: 'Не вдалося ініціалізувати всі пристрої.',
		UnknownError: 'Сталася невідома помилка.',
	},
} as const
