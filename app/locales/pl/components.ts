export default {
	controls: {
		turnMicOff: 'Wyłącz mikrofon ({{shortcut}})',
		turnMicOn: 'Włącz mikrofon ({{shortcut}})',
		turnCameraOff: 'Wyłącz kamerę ({{shortcut}})',
		turnCameraOn: 'Włącz kamerę ({{shortcut}})',
		shareScreen: 'Udostępnij ekran',
		raiseHand: 'Podnieś rękę',
		lowerHand: 'Opuść rękę',
		talkingWhileMuted: 'Mówisz z wyłączonym mikrofonem?',
		unmuteToTalk: 'Włącz mikrofon, aby rozmawiać',
		cannotUnmute: 'Nie można włączyć mikrofonu',
		micUnavailable:
			'Mikrofon niedostępny. Użytkownik nie może włączyć mikrofonu.',
		micUnavailableAria:
			'Mikrofon użytkownika jest niedostępny, nie można włączyć mikrofonu.',
		muteUser: 'Wycisz {{displayName}}',
		muteConfirmTitle: 'Wycisz {{displayName}}',
		muteConfirmDescription:
			'Będą musieli sami włączyć mikrofon, aby być ponownie słyszalni.',
		mute: 'Wycisz',
	},
	settings: {
		blurBackground: 'Rozmyj tło',
		suppressNoise: 'Tłumienie szumów',
	},
	ai: {
		removeAI: 'Usuń AI',
		inviteAI: 'Zaproś AI',
	},
	permissions: {
		permissionDenied: 'Odmowa dostępu',
		reEnablePermission:
			'Musisz przejść do ustawień przeglądarki i ręcznie ponownie włączyć uprawnienie.',
		grantPermissionText:
			'Aby korzystać z Family Meetings, musisz przyznać dostęp do kamery i mikrofonu. Zostaniesz poproszony o dostęp.',
	},
	participants: {
		participantCount_one: '{{count}} Uczestnik',
		participantCount_few: '{{count}} Uczestników',
		participantCount_many: '{{count}} Uczestników',
		participantCount_other: '{{count}} Uczestnika',
		autoMaximized: 'Automatycznie maksymalizowane (2 uczestników)',
		maximize: 'Maksymalizuj',
		restore: 'Przywróć',
	},
	overflow: {
		moreOptions: 'Więcej opcji',
		enableAudioOnly: 'Włącz tylko audio',
		disableAudioOnly: 'Wyłącz tylko audio',
		enableDataSaver: 'Włącz oszczędzanie danych',
		disableDataSaver: 'Wyłącz oszczędzanie danych',
		reportBug: 'Zgłoś błąd',
	},
	e2ee: {
		safetyNumber: 'Numer Bezpieczeństwa',
		establishingSecureConnection: 'Nawiązywanie bezpiecznego połączenia...',
	},
	bugReport: {
		title: 'Zgłoś błąd',
		description: 'Zespół Calls zostanie powiadomiony ze szczegółami śledzenia.',
		debugInfo: 'Informacje diagnostyczne (dołączone automatycznie)',
		descriptionLabel: 'Opis',
		submit: 'Wyślij',
		submitting: 'Wysyłanie...',
		copy: 'Kopiuj',
		copied: 'Skopiowano!',
		thankYou: 'Dziękujemy!',
		submitted: 'Twoje zgłoszenie zostało wysłane!',
	},
	inviteAi: {
		title: 'Zaproś AI',
		instructionsLabel: 'Instrukcje',
		voiceLabel: 'Głos',
		defaultInstructions:
			'Jesteś pomocnym i zwięzłym asystentem AI dla aplikacji wideo czatu o nazwie Family Meetings.',
	},
	userActions: {
		joined: 'dołączył',
		left: 'opuścił',
	},
} as const
