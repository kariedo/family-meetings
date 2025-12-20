import { Icon } from './Icon/Icon'

type E2EEStatus = 'active' | 'recovering' | 'failed' | 'disabled'

interface Props {
	status: E2EEStatus
	safetyNumber?: string
	onRecovery?: () => void
	recoveryProgress?: string
	className?: string
}

/**
 * Visual indicator showing E2EE encryption status
 * Follows existing component patterns like SafetyNumberToast
 */
export function E2EEStatusIndicator({
	status,
	safetyNumber,
	onRecovery,
	recoveryProgress,
	className = '',
}: Props) {
	const getStatusConfig = () => {
		switch (status) {
			case 'active':
				return {
					icon: 'lockClosed' as const,
					color: 'text-green-600',
					bgColor: 'bg-green-100',
					borderColor: 'border-green-200',
					label: 'End-to-end encrypted',
					sublabel: safetyNumber ? `Safety: ${safetyNumber}` : undefined,
				}
			case 'recovering':
				return {
					icon: 'arrowPath' as const,
					color: 'text-yellow-600',
					bgColor: 'bg-yellow-100',
					borderColor: 'border-yellow-200',
					label: 'Restoring encryption...',
					sublabel: recoveryProgress || 'Please wait',
				}
			case 'failed':
				return {
					icon: 'exclamationTriangle' as const,
					color: 'text-red-600',
					bgColor: 'bg-red-100',
					borderColor: 'border-red-200',
					label: 'Encryption failed',
					sublabel: 'Click to retry',
				}
			case 'disabled':
				return {
					icon: 'lockOpen' as const,
					color: 'text-gray-500',
					bgColor: 'bg-gray-100',
					borderColor: 'border-gray-200',
					label: 'Encryption disabled',
					sublabel: undefined,
				}
		}
	}

	const config = getStatusConfig()
	const isClickable = status === 'failed' && onRecovery

	return (
		<div
			className={`
				inline-flex items-center gap-2 px-3 py-2 rounded-lg border
				${config.bgColor} ${config.borderColor} ${config.color}
				${isClickable ? 'cursor-pointer hover:opacity-80 transition-opacity' : ''}
				${className}
			`.trim()}
			onClick={isClickable ? onRecovery : undefined}
		>
			<Icon
				type={config.icon}
				className={`w-4 h-4 ${status === 'recovering' ? 'animate-spin' : ''}`}
			/>
			<div className="flex flex-col">
				<span className="text-sm font-medium leading-none">{config.label}</span>
				{config.sublabel && (
					<span className="text-xs opacity-75 mt-1 leading-none">
						{config.sublabel}
					</span>
				)}
			</div>
		</div>
	)
}

/**
 * Compact version for toolbar use
 */
export function E2EEStatusIcon({
	status,
	className = 'w-5 h-5',
}: {
	status: E2EEStatus
	className?: string
}) {
	const getIconConfig = () => {
		switch (status) {
			case 'active':
				return {
					icon: 'lockClosed' as const,
					color: 'text-green-600',
					title: 'End-to-end encrypted',
				}
			case 'recovering':
				return {
					icon: 'arrowPath' as const,
					color: 'text-yellow-600',
					title: 'Restoring encryption...',
				}
			case 'failed':
				return {
					icon: 'exclamationTriangle' as const,
					color: 'text-red-600',
					title: 'Encryption failed',
				}
			case 'disabled':
				return {
					icon: 'lockOpen' as const,
					color: 'text-gray-500',
					title: 'Encryption disabled',
				}
		}
	}

	const config = getIconConfig()

	return (
		<Icon
			type={config.icon}
			className={`
				${className} ${config.color}
				${status === 'recovering' ? 'animate-spin' : ''}
			`.trim()}
		/>
	)
}
