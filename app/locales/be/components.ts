export default {
	controls: {
		turnMicOff: 'Выключыць мікрафон ({{shortcut}})',
		turnMicOn: 'Уключыць мікрафон ({{shortcut}})',
		turnCameraOff: 'Выключыць камеру ({{shortcut}})',
		turnCameraOn: 'Уключыць камеру ({{shortcut}})',
		shareScreen: 'Падзяліцца экранам',
		raiseHand: 'Падняць руку',
		lowerHand: 'Апусціць руку',
		talkingWhileMuted: 'Гавораце з выключаным мікрафонам?',
		unmuteToTalk: 'Уключыць мікрафон для размовы',
		cannotUnmute: 'Немагчыма ўключыць мікрафон',
		micUnavailable:
			'Мікрафон недаступны. Карыстальнік не можа ўключыць мікрафон.',
		micUnavailableAria:
			'Мікрафон карыстальніка недаступны, немагчыма ўключыць мікрафон.',
		muteUser: 'Заглушыць {{displayName}}',
		muteConfirmTitle: 'Заглушыць {{displayName}}',
		muteConfirmDescription:
			'Яны павінны будуць уключыць мікрафон самастойна, каб іх было чутна зноў.',
		mute: 'Заглушыць',
	},
	settings: {
		blurBackground: 'Размыць фон',
		suppressNoise: 'Падаўленне шуму',
	},
	ai: {
		removeAI: 'Выдаліць ШІ',
		inviteAI: 'Запрасіць ШІ',
	},
	permissions: {
		permissionDenied: 'Дазвол адмоўлены',
		reEnablePermission:
			'Вам трэба зайсці ў налады браўзера і ўручную ўключыць дазвол.',
		grantPermissionText:
			'Каб выкарыстоўваць Сямейныя Сустрэчы, вам трэба даць дазвол на доступ да камеры і мікрафона. Вас попросяць даць дазвол.',
	},
	participants: {
		participantCount_one: '{{count}} удзельнік',
		participantCount_other: '{{count}} удзельнікаў',
		autoMaximized: 'Аўта-павялічана (2 удзельнікі)',
		maximize: 'Павялічыць',
		restore: 'Аднавіць',
	},
	overflow: {
		moreOptions: 'Больш опцый',
		enableAudioOnly: 'Уключыць толькі аўдыё',
		disableAudioOnly: 'Выключыць толькі аўдыё',
		enableDataSaver: 'Уключыць эканомію трафіку',
		disableDataSaver: 'Выключыць эканомію трафіку',
		reportBug: 'Паведаміць пра памылку',
	},
	e2ee: {
		safetyNumber: 'Нумар Бяспекі',
		establishingSecureConnection: 'Устанаўленне бяспечнага злучэння...',
	},
	bugReport: {
		title: 'Паведаміць пра памылку',
		description: 'Каманда Calls будзе апавешчана з дэталямі трасіроўкі.',
		debugInfo: 'Адладачная інфармацыя (уключана аўтаматычна)',
		descriptionLabel: 'Апісанне',
		submit: 'Адправіць',
		submitting: 'Адпраўка...',
		copy: 'Капіяваць',
		copied: 'Скапіявана!',
		thankYou: 'Дзякуй!',
		submitted: 'Ваша паведамленне адпраўлена!',
	},
	inviteAi: {
		title: 'Запрасіць ШІ',
		instructionsLabel: 'Інструкцыі',
		voiceLabel: 'Голас',
		defaultInstructions:
			'Вы карысны і сціслы памочнік ШІ для відэачата пад назвай Сямейныя Сустрэчы.',
	},
	userActions: {
		joined: 'далучыўся',
		left: 'пакінуў',
	},
} as const
