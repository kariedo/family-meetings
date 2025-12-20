import { VisuallyHidden } from '@radix-ui/react-visually-hidden'
import type { FC } from 'react'
import { useTranslation } from 'react-i18next'
import { useRoomContext } from '~/hooks/useRoomContext'
import { useUserMetadata } from '~/hooks/useUserMetadata'
import type { ClientMessage, User } from '~/types/Messages'
import AlertDialog from './AlertDialog'
import type { ButtonProps } from './Button'
import { Button } from './Button'
import { Icon } from './Icon/Icon'
import { Tooltip } from './Tooltip'

interface MuteUserButtonProps {
	displayType?: ButtonProps['displayType']
	mutedDisplayType?: ButtonProps['displayType']
	user: User
}

export const MuteUserButton: FC<MuteUserButtonProps> = ({
	user,
	displayType = 'secondary',
	mutedDisplayType = 'danger',
}) => {
	const { t } = useTranslation('components')
	const { room } = useRoomContext()
	const { data } = useUserMetadata(user.name)

	if (user.tracks.audioUnavailable) {
		return (
			<Tooltip content={t('controls.micUnavailable')}>
				<Button disabled displayType="secondary">
					<Icon type="micOff" className="text-red-700 dark:text-red-400" />
					<VisuallyHidden>{t('controls.micUnavailableAria')}</VisuallyHidden>
				</Button>
			</Tooltip>
		)
	}

	return (
		<AlertDialog.Root>
			{user.tracks.audioEnabled ? (
				<Tooltip
					content={t('controls.muteUser', { displayName: data?.displayName })}
				>
					<AlertDialog.Trigger asChild>
						<Button
							displayType={displayType}
							disabled={!user.tracks.audioEnabled}
						>
							<Icon type="micOn" />
						</Button>
					</AlertDialog.Trigger>
				</Tooltip>
			) : (
				<Tooltip content={t('controls.cannotUnmute')}>
					<Button displayType={mutedDisplayType} disabled>
						<Icon type="micOff" />
					</Button>
				</Tooltip>
			)}

			<AlertDialog.Portal>
				<AlertDialog.Overlay />
				<AlertDialog.Content
					// If we don't prevent the alert from restoring focus the tooltip
					// will continue to show when we don't want it to.
					onCloseAutoFocus={(e) => e.preventDefault()}
				>
					<AlertDialog.Title>
						{t('controls.muteConfirmTitle', { displayName: data?.displayName })}
					</AlertDialog.Title>
					<AlertDialog.Description>
						{t('controls.muteConfirmDescription')}
					</AlertDialog.Description>
					<AlertDialog.Actions>
						<AlertDialog.Cancel asChild>
							<Button className="text-sm" displayType="secondary">
								{t('common:actions.dismiss', { ns: 'common' })}
							</Button>
						</AlertDialog.Cancel>
						<AlertDialog.Action asChild>
							<Button
								onClick={() => {
									room.websocket.send(
										JSON.stringify({
											type: 'muteUser',
											id: user.id,
										} satisfies ClientMessage)
									)
								}}
								className="text-sm"
								displayType="danger"
							>
								{t('controls.mute')}
							</Button>
						</AlertDialog.Action>
					</AlertDialog.Actions>
				</AlertDialog.Content>
			</AlertDialog.Portal>
		</AlertDialog.Root>
	)
}
