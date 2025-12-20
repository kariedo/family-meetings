import { useState } from 'react'
import { Button } from './Button'
import { Icon } from './Icon/Icon'

interface Props {
	onResetE2EE: () => Promise<void>
	onRoomWideReset?: () => Promise<void>
	recoveryAttempts?: number
	isRecovering?: boolean
	className?: string
}

/**
 * Manual E2EE recovery controls for users when automatic recovery fails
 * Provides escalating recovery options based on attempt count
 */
export function E2EERecoveryButton({
	onResetE2EE,
	onRoomWideReset,
	recoveryAttempts = 0,
	isRecovering = false,
	className = '',
}: Props) {
	const [isResetting, setIsResetting] = useState(false)

	const handleReset = async () => {
		if (isResetting || isRecovering) return

		try {
			setIsResetting(true)
			await onResetE2EE()
		} catch (error) {
			console.error('Failed to reset E2EE:', error)
		} finally {
			setIsResetting(false)
		}
	}

	const handleRoomWideReset = async () => {
		if (isResetting || isRecovering || !onRoomWideReset) return

		try {
			setIsResetting(true)
			await onRoomWideReset()
		} catch (error) {
			console.error('Failed to reset room-wide E2EE:', error)
		} finally {
			setIsResetting(false)
		}
	}

	// Show different options based on recovery attempts
	const showRoomWideOption = recoveryAttempts >= 2 && onRoomWideReset

	if (isRecovering) {
		return (
			<div className={`flex items-center gap-2 ${className}`}>
				<Icon
					type="arrowPath"
					className="w-4 h-4 animate-spin text-yellow-600"
				/>
				<span className="text-sm text-yellow-600">
					Recovering encryption...
				</span>
			</div>
		)
	}

	return (
		<div className={`flex flex-col gap-2 ${className}`}>
			{/* Primary recovery button */}
			<Button
				displayType="secondary"
				onClick={handleReset}
				disabled={isResetting}
				className="flex items-center gap-2"
			>
				<Icon
					type="arrowPath"
					className={`w-4 h-4 ${isResetting ? 'animate-spin' : ''}`}
				/>
				{isResetting ? 'Resetting...' : 'Reset Encryption'}
			</Button>

			{/* Room-wide reset option after multiple failures */}
			{showRoomWideOption && (
				<>
					<div className="text-xs text-gray-500 text-center">
						Still having issues?
					</div>
					<Button
						onClick={handleRoomWideReset}
						disabled={isResetting}
						className="flex items-center gap-2 text-orange-600 border-orange-200 hover:bg-orange-50"
					>
						<Icon
							type="userGroup"
							className={`w-4 h-4 ${isResetting ? 'animate-spin' : ''}`}
						/>
						Reset for Everyone
					</Button>
					<div className="text-xs text-gray-500 text-center leading-tight">
						This will reset encryption for all participants
					</div>
				</>
			)}

			{/* Recovery attempt counter */}
			{recoveryAttempts > 0 && (
				<div className="text-xs text-gray-400 text-center">
					{recoveryAttempts} recovery attempt{recoveryAttempts === 1 ? '' : 's'}
				</div>
			)}
		</div>
	)
}

/**
 * Compact recovery button for toolbar use
 */
export function E2EERecoveryToolbarButton({
	onResetE2EE,
	isRecovering = false,
}: {
	onResetE2EE: () => Promise<void>
	isRecovering?: boolean
}) {
	const [isResetting, setIsResetting] = useState(false)

	const handleReset = async () => {
		if (isResetting || isRecovering) return

		try {
			setIsResetting(true)
			await onResetE2EE()
		} catch (error) {
			console.error('Failed to reset E2EE:', error)
		} finally {
			setIsResetting(false)
		}
	}

	const isWorking = isResetting || isRecovering

	return (
		<Button
			displayType="ghost"
			onClick={handleReset}
			disabled={isWorking}
			className="flex items-center gap-1 text-orange-600 hover:bg-orange-50"
			title={isRecovering ? 'Encryption recovering...' : 'Reset encryption'}
		>
			<Icon
				type="arrowPath"
				className={`w-4 h-4 ${isWorking ? 'animate-spin' : ''}`}
			/>
			{isWorking ? 'Working...' : 'Fix E2EE'}
		</Button>
	)
}

/**
 * Warning dialog content for room-wide reset
 */
export function RoomWideResetWarning({
	onConfirm,
	onCancel,
}: {
	onConfirm: () => void
	onCancel: () => void
}) {
	return (
		<div className="p-6 bg-white rounded-lg shadow-lg max-w-md">
			<div className="flex items-center gap-3 mb-4">
				<Icon type="exclamationTriangle" className="w-6 h-6 text-orange-500" />
				<h3 className="text-lg font-medium">Reset Encryption for Everyone?</h3>
			</div>

			<div className="space-y-3 text-sm text-gray-600 mb-6">
				<p>
					This will reset end-to-end encryption for all participants in the
					room:
				</p>
				<ul className="list-disc list-inside space-y-1 ml-2">
					<li>Everyone will temporarily lose encryption</li>
					<li>All participants will need to rejoin the encrypted group</li>
					<li>New safety numbers will be generated</li>
					<li>The process may take 10-30 seconds</li>
				</ul>
				<p className="font-medium text-gray-700">
					The call will remain encrypted throughout this process.
				</p>
			</div>

			<div className="flex gap-3 justify-end">
				<Button displayType="secondary" onClick={onCancel}>
					Cancel
				</Button>
				<Button
					displayType="primary"
					onClick={onConfirm}
					className="bg-orange-600 hover:bg-orange-700"
				>
					Reset for Everyone
				</Button>
			</div>
		</div>
	)
}
