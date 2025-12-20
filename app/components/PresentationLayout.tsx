import { useOrientation } from '~/hooks/useOrientation'
import type { User } from '~/types/Messages'
import { cn } from '~/utils/style'
import { Participant } from './Participant'

interface PresentationLayoutProps {
	screenshareParticipant: User
	otherParticipants: User[]
	isMobile: boolean
	gridGap: number
}

export function PresentationLayout({
	screenshareParticipant,
	otherParticipants,
	isMobile,
	gridGap,
}: PresentationLayoutProps) {
	const orientation = useOrientation()

	const isLandscapeMobile = isMobile && orientation === 'landscape'

	return (
		<div
			className={cn(
				'relative h-full w-full flex',
				isLandscapeMobile ? 'flex-row' : 'flex-col'
			)}
			style={{ '--gap': gridGap + 'px' } as any}
		>
			<div className="flex-1 relative bg-zinc-900 overflow-hidden">
				<Participant
					key={screenshareParticipant.id}
					id={screenshareParticipant.id}
					user={screenshareParticipant}
					style={{
						position: 'absolute',
						inset: 0,
						width: '100%',
						height: '100%',
					}}
				/>
			</div>

			{otherParticipants.length > 0 && (
				<div
					className={cn(
						'bg-zinc-800 flex gap-2 p-2 overflow-auto',
						isLandscapeMobile
							? 'w-[140px] flex-col h-full'
							: 'h-[120px] md:h-[150px] flex-row w-full'
					)}
				>
					{otherParticipants.map((participant) => (
						<div
							key={participant.id}
							className={cn(
								'flex-shrink-0 rounded-lg overflow-hidden',
								isLandscapeMobile
									? 'w-full aspect-[4/3]'
									: 'w-[160px] md:w-[200px] h-full'
							)}
						>
							<Participant
								id={participant.id}
								user={participant}
								style={{
									position: 'relative',
									width: '100%',
									height: '100%',
								}}
							/>
						</div>
					))}
				</div>
			)}
		</div>
	)
}
