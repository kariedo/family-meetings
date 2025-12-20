import { VisuallyHidden } from '@radix-ui/react-visually-hidden'
import type { FC } from 'react'
import { useTranslation } from 'react-i18next'
import { useKey } from 'react-use'
import { useDeviceErrorMessage } from '~/hooks/useDeviceErrorMessage'
import useIsSpeaking from '~/hooks/useIsSpeaking'
import { useRoomContext } from '~/hooks/useRoomContext'
import { metaKey } from '~/utils/metaKey'
import type { ButtonProps } from './Button'
import { Button } from './Button'
import { Icon } from './Icon/Icon'
import Toast from './Toast'
import { Tooltip } from './Tooltip'

export const MicButton: FC<
	ButtonProps & {
		warnWhenSpeakingWhileMuted?: boolean
	}
> = ({ onClick, warnWhenSpeakingWhileMuted, ...rest }) => {
	const { t } = useTranslation('components')
	const getErrorMessage = useDeviceErrorMessage()
	const {
		userMedia: {
			turnMicOn,
			turnMicOff,
			audioEnabled,
			audioUnavailableReason,
			audioMonitorStreamTrack,
		},
	} = useRoomContext()

	const toggle = () => {
		audioEnabled ? turnMicOff() : turnMicOn()
	}

	useKey((e) => {
		if (e.key === 'd' && e.metaKey) {
			e.preventDefault()
			return true
		}
		return false
	}, toggle)

	const isSpeaking = useIsSpeaking(audioMonitorStreamTrack)

	const audioUnavailableMessage = audioUnavailableReason
		? getErrorMessage(audioUnavailableReason)
		: null

	return (
		<>
			<Tooltip
				content={
					audioUnavailableMessage ??
					t(audioEnabled ? 'controls.turnMicOff' : 'controls.turnMicOn', {
						shortcut: `${metaKey}D`,
					})
				}
			>
				<Button
					displayType={audioEnabled ? 'secondary' : 'danger'}
					disabled={!!audioUnavailableMessage}
					onClick={(e) => {
						toggle()
						onClick && onClick(e)
					}}
					{...rest}
				>
					<VisuallyHidden>
						{t(audioEnabled ? 'controls.turnMicOff' : 'controls.turnMicOn', {
							shortcut: `${metaKey}D`,
						})}
					</VisuallyHidden>
					<Icon type={audioEnabled ? 'micOn' : 'micOff'} />
				</Button>
			</Tooltip>
			{isSpeaking && !audioEnabled && warnWhenSpeakingWhileMuted && (
				<Toast.Root
					className="flex items-center gap-3 text-sm"
					open
					type="foreground"
				>
					<Toast.Title className="ToastTitle">
						{t('controls.talkingWhileMuted')}
					</Toast.Title>
					<Toast.Action
						className="ToastAction"
						asChild
						altText={t('controls.unmuteToTalk')}
					>
						<Button displayType="danger" onClick={toggle}>
							<VisuallyHidden>
								{t('controls.turnMicOn', { shortcut: `${metaKey}D` })}
							</VisuallyHidden>
							<Icon type="micOff" />
						</Button>
					</Toast.Action>
				</Toast.Root>
			)}
		</>
	)
}
