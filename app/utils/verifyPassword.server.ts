/**
 * Secure password verification with constant-time comparison
 * to prevent timing attacks
 */

export async function verifyPassword(
	inputPassword: string,
	correctPassword: string
): Promise<boolean> {
	// Convert both strings to Uint8Arrays for constant-time comparison
	const encoder = new TextEncoder()
	const inputBytes = encoder.encode(inputPassword)
	const correctBytes = encoder.encode(correctPassword)

	// Make both arrays the same length to avoid timing differences
	const maxLength = Math.max(inputBytes.length, correctBytes.length)
	const paddedInput = new Uint8Array(maxLength)
	const paddedCorrect = new Uint8Array(maxLength)

	paddedInput.set(inputBytes)
	paddedCorrect.set(correctBytes)

	// Constant-time comparison
	let result = 0
	for (let i = 0; i < maxLength; i++) {
		result |= paddedInput[i] ^ paddedCorrect[i]
	}

	// Also check that the original lengths match
	result |= inputBytes.length ^ correctBytes.length

	return result === 0
}
