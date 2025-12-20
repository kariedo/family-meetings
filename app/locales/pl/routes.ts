export default {
	index: {
		title: 'Family Meetings',
		userLoggedInAs: 'Zalogowany jako {{displayName}}',
		newRoom: 'Nowy Pokój',
		orJoinRoom: 'Lub dołącz do pokoju',
		joinBack: 'WRÓĆ DO {{roomName}}',
		joinBackRecent: 'WRÓĆ DO Ostatniego Pokoju',
	},
	setUsername: {
		enterDisplayName: 'Wprowadź swoją nazwę wyświetlaną',
	},
	roomLobby: {
		userCount_one: '{{count}} użytkownik w pokoju',
		userCount_few: '{{count}} użytkowników w pokoju',
		userCount_many: '{{count}} użytkowników w pokoju',
		userCount_other: '{{count}} użytkownika w pokoju',
	},
	siteLogin: {
		title: 'Dostęp do Strony',
		description:
			'Ta strona jest chroniona hasłem. Wprowadź hasło, aby kontynuować.',
		passwordLabel: 'Hasło',
		enterSite: 'Wejdź na Stronę',
		incorrectPassword: 'Nieprawidłowe hasło. Spróbuj ponownie.',
	},
} as const
