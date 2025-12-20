import { useCallback, useEffect, useState } from 'react'
import { createGlobalState, useLocalStorage } from 'react-use'

/**
 * A minimal localStorage hook that only reads on mount and writes on demand.
 * Unlike useLocalStorage from react-use, this NEVER auto-initializes localStorage.
 */
function useLocalStorageReadOnly<T>(
	key: string
): [T | undefined, (value: T | undefined) => void] {
	const [value, setValue] = useState<T | undefined>(() => {
		if (typeof window === 'undefined') return undefined
		try {
			const item = window.localStorage.getItem(key)
			return item ? JSON.parse(item) : undefined
		} catch (error) {
			console.warn(`Error reading localStorage key "${key}":`, error)
			return undefined
		}
	})

	const setStoredValue = useCallback(
		(newValue: T | undefined) => {
			try {
				setValue(newValue)
				if (typeof window !== 'undefined') {
					if (newValue === undefined) {
						window.localStorage.removeItem(key)
					} else {
						window.localStorage.setItem(key, JSON.stringify(newValue))
					}
				}
			} catch (error) {
				console.warn(`Error setting localStorage key "${key}":`, error)
			}
		},
		[key]
	)

	return [value, setStoredValue]
}

/**
 * Unfortunately the useLocalStorage hook from react-use does not
 * keep the values in sync if the same key is used in multiple places.
 * We can fix this by combining useLocalStorage with createGlobalState.
 */
function createGlobalPersistedState<T>(key: string, defaultValue: T) {
	const useGlobalState = createGlobalState<T>(defaultValue)
	return () => {
		const [globalState, setGlobalState] = useGlobalState()
		const [localStorageState, setLocalStorageState] = useLocalStorage<T>(
			key,
			defaultValue
		)

		useEffect(() => {
			// Only write to localStorage if globalState is different from localStorage
			// This prevents overwriting localStorage with default value on mount
			if (globalState !== localStorageState) {
				setLocalStorageState(globalState)
			}
		}, [globalState, setLocalStorageState, localStorageState])

		return [localStorageState, setGlobalState] as const
	}
}

/**
 * Like createGlobalPersistedState, but doesn't auto-initialize localStorage.
 * Use this when you want to distinguish between "no preference set" and "preference set to default".
 * Uses custom read-only localStorage hook to prevent any auto-initialization.
 * Only persists when setGlobalState is explicitly called, not on mount.
 */
function createGlobalPersistedStateNoInit<T>(key: string, defaultValue: T) {
	const useGlobalState = createGlobalState<T>(defaultValue)
	return () => {
		const [globalState, setGlobalState] = useGlobalState()
		// Use our custom hook that never auto-initializes
		const [localStorageState, setLocalStorageState] =
			useLocalStorageReadOnly<T>(key)

		// Wrapper that writes to both global state AND localStorage
		const setStateAndPersist = useCallback(
			(value: T) => {
				setGlobalState(value)
				setLocalStorageState(value)
			},
			[setGlobalState, setLocalStorageState]
		)

		// Return localStorage value (or undefined if not set), and setter that always persists
		return [localStorageState, setStateAndPersist] as const
	}
}

export const useVideoInputDeviceId = createGlobalPersistedState<
	string | undefined
>('videoinput-device-id', undefined)
export const useVideoInputDeviceLabel = createGlobalPersistedState<
	string | undefined
>('videoinput-device-label', undefined)
export const useAudioInputDeviceId = createGlobalPersistedState<
	string | undefined
>('audioinput-device-id', undefined)
export const useAudioInputDeviceLabel = createGlobalPersistedState<
	string | undefined
>('audioinput-device-label', undefined)
export const useAudioOutputDeviceId = createGlobalPersistedState<
	string | undefined
>('audiooutput-device-id', undefined)

// Broadcasting state persistence - uses NoInit variant so undefined means "no preference"
// true = mic/camera was ON when user left
// false = mic/camera was OFF when user left
// undefined = no preference saved (use default behavior)
export const useAudioBroadcastEnabled =
	createGlobalPersistedStateNoInit<boolean>('audio-broadcast-enabled', true)
export const useVideoBroadcastEnabled =
	createGlobalPersistedStateNoInit<boolean>('video-broadcast-enabled', false)

// Export the createGlobalPersistedState functions for use in other hooks
export { createGlobalPersistedState, createGlobalPersistedStateNoInit }
