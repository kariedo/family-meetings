// Ukrainian translations
export default {
	controls: {
		turnMicOff: 'Вимкнути мікрафон ({{shortcut}})',
		turnMicOn: 'Увімкнути мікрафон ({{shortcut}})',
		turnCameraOff: 'Вимкнути камеру ({{shortcut}})',
		turnCameraOn: 'Увімкнути камеру ({{shortcut}})',
		shareScreen: 'Поділитися екраном',
		raiseHand: 'Підняти руку',
		lowerHand: 'Опустити руку',
		talkingWhileMuted: 'Говорите з вимкненим мікрафоном?',
		unmuteToTalk: 'Увімкніть мікрафон для розмови',
		cannotUnmute: 'Неможливо увімкнути мікрафон',
		micUnavailable:
			'Мікрафон недоступний. Користувач не може увімкнути мікрафон.',
		micUnavailableAria:
			'Мікрафон користувача недоступний, неможливо увімкнути мікрафон.',
		muteUser: 'Вимкнути звук {{displayName}}',
		muteConfirmTitle: 'Вимкнути звук {{displayName}}',
		muteConfirmDescription:
			'Їм потрібно буде самостійно увімкнути мікрафон, щоб їх знову почули.',
		mute: 'Вимкнути звук',
	},
	settings: {
		blurBackground: 'Розмиття фону',
		suppressNoise: 'Придушення шуму',
	},
	ai: {
		removeAI: 'Видалити AI',
		inviteAI: 'Запросити AI',
	},
	permissions: {
		permissionDenied: 'Дозвіл відхилено',
		reEnablePermission:
			'Вам потрібно зайти в налаштування браузера та вручну повторно увімкнути дозвіл.',
		grantPermissionText:
			'Для використання Сімейних Зустрічей вам потрібно надати дозвіл на доступ до камери та мікрофона. Вас попросять надати доступ.',
	},
	participants: {
		participantCount_one: '{{count}} Учасник',
		participantCount_other: '{{count}} Учасників',
		autoMaximized: 'Автоматично розгорнуто (2 учасники)',
		maximize: 'Розгорнути',
		restore: 'Відновити',
	},
	overflow: {
		moreOptions: 'Більше опцій',
		enableAudioOnly: 'Увімкнути режим лише аудіо',
		disableAudioOnly: 'Вимкнути режим лише аудіо',
		enableDataSaver: 'Увімкнути економію трафіку',
		disableDataSaver: 'Вимкнути економію трафіку',
		reportBug: 'Повідомити про помилку',
	},
	e2ee: {
		safetyNumber: 'Номер Безпеки',
		establishingSecureConnection: "Встановлення безпечного з'єднання...",
	},
	bugReport: {
		title: 'Повідомити про помилку',
		description: 'Команда Calls буде повідомлена з деталями трасування.',
		debugInfo: 'Налагоджувальна інформація (включена автоматично)',
		descriptionLabel: 'Опис',
		submit: 'Надіслати',
		submitting: 'Надсилання...',
		copy: 'Копіювати',
		copied: 'Скопійовано!',
		thankYou: 'Дякуємо!',
		submitted: 'Ваше повідомлення надіслано!',
	},
	inviteAi: {
		title: 'Запросити AI',
		instructionsLabel: 'Інструкції',
		voiceLabel: 'Голос',
		defaultInstructions:
			'Ви корисний і стислий AI-асистент для застосунку відеочату під назвою Сімейні Зустрічі.',
	},
	userActions: {
		joined: 'приєднався',
		left: 'покинув зустріч',
	},
} as const
