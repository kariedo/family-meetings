import { useCallback, useEffect, useMemo, useState } from 'react'
import type { User } from '~/types/Messages'
import { useRoomContext } from './useRoomContext'

/**
 * Returns an updated list with as few
 * changes as possible to the stable list.
 *
 * Items that are not in the new roster will
 * be dropped with their positions being filled
 * by new items.
 *
 */
export const resolveRoster = <T extends { id: string }>(
	currentRoster: T[],
	newRoster: T[]
) => {
	const newRosterMap = new Map(newRoster.map((item) => [item.id, item]))
	const currentRosterMap = new Map(currentRoster.map((item) => [item.id, item]))
	const remainingNewItems = newRoster.filter(
		({ id }) => !currentRosterMap.has(id)
	)
	return currentRoster
		.reduce((acc: T[], currentRosterItem) => {
			const item = newRosterMap.get(currentRosterItem.id)
			if (item === undefined) {
				const firstNewItem = remainingNewItems[0]
				if (!firstNewItem) return acc
				acc.push(firstNewItem)
				remainingNewItems.splice(0, 1)
			} else {
				acc.push(item)
			}
			return acc
		}, [])
		.concat(remainingNewItems)
}

export const screenshareSuffix = '_screenshare'

export default function useStageManager(
	users: User[],
	limit: number,
	self?: User,
	excludeSelf: boolean = false
) {
	const { setPinnedTileIds } = useRoomContext()
	const usersAndScreenshares = useMemo(
		() =>
			users.concat(self ? [self] : []).flatMap((u) =>
				u.tracks.screenShareEnabled
					? [
							u,
							{
								...u,
								id: u.id + screenshareSuffix,
								tracks: {
									...u.tracks,
									video: u.tracks.screenshare,
									videoEnabled: u.tracks.screenShareEnabled,
								},
							},
						]
					: [u]
			),
		[self, users]
	)

	const [actorsOnStage, setActorsOnStage] = useState<User[]>(
		usersAndScreenshares.slice(0, limit)
	)
	const [activityRecord, setActivityRecord] = useState<Record<string, number>>(
		{}
	)

	const recordActivity = useCallback((actor: User) => {
		setActivityRecord((ah) => ({ ...ah, [actor.id]: Date.now() }))
	}, [])

	const actorsThatShouldBeOnStage = useMemo(
		() =>
			[...usersAndScreenshares]
				.sort((a, b) => {
					// Skip self-view prioritization when excluded
					// Why: When excludeSelf is true, we don't want self in the list at all,
					// so there's no point in prioritizing it to the top
					if (!excludeSelf) {
						if (a.id === self?.id) return -1
						if (b.id === self?.id) return 1
					}

					// Always prioritize screenshares (including self's screenshare)
					// Why: Screenshares are important content, even if self-camera is hidden
					// Note: Self's screenshare has ID "self.id_screenshare", not "self.id",
					// so it won't be filtered out by the excludeSelf logic below
					if (
						a.id.includes(screenshareSuffix) &&
						!b.id.includes(screenshareSuffix)
					)
						return -1
					if (
						!a.id.includes(screenshareSuffix) &&
						b.id.includes(screenshareSuffix)
					)
						return 1

					// sort by activity
					return (activityRecord[b.id] ?? 0) - (activityRecord[a.id] ?? 0)
				})
				// Filter out self when excluded
				// Why: We filter BEFORE slicing to ensure we get the full limit of non-self users
				// Logic: Keep user if (!excludeSelf) OR (user is not self)
				.filter((user) => !excludeSelf || user.id !== self?.id)
				.slice(0, limit),
		[activityRecord, limit, self?.id, usersAndScreenshares, excludeSelf]
	)

	const newUsers = useMemo(
		() =>
			usersAndScreenshares.filter((a) => activityRecord[a.id] === undefined),
		[activityRecord, usersAndScreenshares]
	)

	useEffect(() => {
		newUsers.forEach((user) => {
			recordActivity(user)
			if (user.id.endsWith(screenshareSuffix)) {
				setPinnedTileIds((ids) => [...ids, user.id])
			}
		})
	}, [newUsers, recordActivity])

	useEffect(() => {
		setActorsOnStage((actorsAlreadyOnStage) =>
			resolveRoster(actorsAlreadyOnStage, actorsThatShouldBeOnStage)
		)
	}, [actorsThatShouldBeOnStage, limit])

	return { actorsOnStage, recordActivity }
}
