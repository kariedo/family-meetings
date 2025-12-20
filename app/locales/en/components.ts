export default {
	controls: {
		turnMicOff: 'Turn mic off ({{shortcut}})',
		turnMicOn: 'Turn mic on ({{shortcut}})',
		turnCameraOff: 'Turn camera off ({{shortcut}})',
		turnCameraOn: 'Turn camera on ({{shortcut}})',
		shareScreen: 'Share screen',
		raiseHand: 'Raise Hand',
		lowerHand: 'Lower hand',
		talkingWhileMuted: 'Talking while muted?',
		unmuteToTalk: 'Unmute to talk',
		cannotUnmute: 'Cannot unmute',
		micUnavailable: 'Mic is unavailable. User cannot unmute.',
		micUnavailableAria: "User's mic is unavailable, cannot unmute.",
		muteUser: 'Mute {{displayName}}',
		muteConfirmTitle: 'Mute {{displayName}}',
		muteConfirmDescription:
			'They will need to unmute themselves to be heard again.',
		mute: 'Mute',
	},
	settings: {
		blurBackground: 'Blur Background',
		suppressNoise: 'Suppress Noise',
	},
	ai: {
		removeAI: 'Remove AI',
		inviteAI: 'Invite AI',
	},
	permissions: {
		permissionDenied: 'Permission denied',
		reEnablePermission:
			'You will need to go into your browser settings and manually re-enable permission.',
		grantPermissionText:
			'In order to use Family Meetings, you will need to grant permission to your camera and microphone. You will be prompted for access.',
	},
	participants: {
		participantCount_one: '{{count}} Participant',
		participantCount_other: '{{count}} Participants',
		autoMaximized: 'Auto-maximized (2 participants)',
		maximize: 'Maximize',
		restore: 'Restore',
	},
	overflow: {
		moreOptions: 'More options',
		enableAudioOnly: 'Enable Audio Only',
		disableAudioOnly: 'Disable Audio Only',
		enableDataSaver: 'Enable Data Saver',
		disableDataSaver: 'Disable Data Saver',
		reportBug: 'Report bug',
	},
	e2ee: {
		safetyNumber: 'Safety Number',
		establishingSecureConnection: 'Establishing secure connection...',
	},
	bugReport: {
		title: 'Report a bug',
		description: 'The Calls team will be notified with tracing details.',
		debugInfo: 'Debug Info (included automatically)',
		descriptionLabel: 'Description',
		submit: 'Submit',
		submitting: 'Submitting...',
		copy: 'Copy',
		copied: 'Copied!',
		thankYou: 'Thank you!',
		submitted: 'Your report has been submitted!',
	},
	inviteAi: {
		title: 'Invite AI',
		instructionsLabel: 'Instructions',
		voiceLabel: 'Voice',
		defaultInstructions:
			'You are a helpful and concise AI assistant for a video chat application called Family Meetings.',
	},
	userActions: {
		joined: 'joined',
		left: 'left',
	},
} as const
