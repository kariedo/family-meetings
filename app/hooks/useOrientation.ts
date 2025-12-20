import { useEffect, useState } from 'react'

export type Orientation = 'portrait' | 'landscape'

/**
 * Detects device orientation based on viewport dimensions.
 *
 * Why: Enables orientation-aware UI layouts for mobile devices.
 * How: Compares window.innerHeight vs window.innerWidth.
 * SSR: Returns 'landscape' as safe default when window is undefined.
 * Edge cases: Square screens (height === width) return 'landscape'.
 */
export function useOrientation(): Orientation {
	// Safe SSR handling: window might be undefined during server-side rendering
	const getOrientation = (): Orientation => {
		if (typeof window === 'undefined') {
			return 'landscape' // Default for SSR - room component doesn't render until client-side anyway
		}
		// Simple and reliable: portrait when taller than wide
		return window.innerHeight > window.innerWidth ? 'portrait' : 'landscape'
	}

	const [orientation, setOrientation] = useState<Orientation>(getOrientation)

	useEffect(() => {
		// Bail out if we're in SSR (defensive programming)
		if (typeof window === 'undefined') return

		const updateOrientation = () => {
			setOrientation(getOrientation())
		}

		// Listen to window resize - covers device rotation
		// Note: Rotation typically triggers 1-3 resize events, not hundreds
		// React batching handles this efficiently, and CSS transitions smooth the layout shift
		window.addEventListener('resize', updateOrientation)

		// Also listen to orientation change event for extra reliability
		// This is optional but provides better coverage across browsers
		if (window.screen?.orientation) {
			window.screen.orientation.addEventListener('change', updateOrientation)
		}

		return () => {
			window.removeEventListener('resize', updateOrientation)
			if (window.screen?.orientation) {
				window.screen.orientation.removeEventListener(
					'change',
					updateOrientation
				)
			}
		}
	}, [])

	return orientation
}
