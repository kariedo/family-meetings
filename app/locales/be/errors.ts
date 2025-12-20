export default {
	connection: {
		timeout: 'Тайм-аут падключэння',
		authError: 'Памылка аўтэнтыфікацыі',
		tooManyAttempts: 'Занадта шмат спроб',
		failed: 'Памылка падключэння',
	},
	permissions: {
		micDenied: 'Доступ да мікрафона адмоўлены',
		cameraDenied: 'Доступ да камеры адмоўлены',
		bothDenied: 'Доступ да мікрафона і камеры адмоўлены',
		enableAndReload: 'Уключыце дазвол і перазагрузіце старонку для далучэння',
	},
	devices: {
		NotAllowedError: 'Дазвол адмоўлены. Дайце дазвол і перазагрузіце.',
		NotFoundError: 'Прылада не знойдзена.',
		NotReadableError: 'Прылада ўжо выкарыстоўваецца.',
		OverconstrainedError: 'Не знойдзена прылады, якая адпавядае абмежаванням.',
		DevicesExhaustedError: 'Усе прылады не змаглі ініціялізавацца.',
		UnknownError: 'Адбылася невядомая памылка.',
	},
} as const
