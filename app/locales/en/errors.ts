export default {
	connection: {
		timeout: 'Connection Timeout',
		authError: 'Authentication Error',
		tooManyAttempts: 'Too Many Attempts',
		failed: 'Connection Failed',
	},
	permissions: {
		micDenied: 'Mic permission was denied',
		cameraDenied: 'Camera permission was denied',
		bothDenied: 'Mic and camera permissions were denied',
		enableAndReload: 'Enable permission and reload the page to join',
	},
	devices: {
		NotAllowedError:
			'Permission was denied. Grant permission and reload to enable.',
		NotFoundError: 'No device was found.',
		NotReadableError: 'Device is already in use.',
		OverconstrainedError: 'No device was found that meets constraints.',
		DevicesExhaustedError: 'All devices failed to initialize.',
		UnknownError: 'An unknown error occurred.',
	},
} as const
