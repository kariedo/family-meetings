import { z } from 'zod'
import type { Env } from '~/types/Env'
import type { ClientMessage, ServerMessage, User } from '~/types/Messages'
import { assertError } from '~/utils/assertError'
import assertNever from '~/utils/assertNever'
import { assertNonNullable } from '~/utils/assertNonNullable'
import getUsername from '~/utils/getUsername.server'

import { eq, sql } from 'drizzle-orm'
import type { DrizzleD1Database } from 'drizzle-orm/d1'
import {
	Server,
	type Connection,
	type ConnectionContext,
	type WSMessage,
} from 'partyserver'
import { getDb, Meetings } from 'schema'
import { RELEASE } from '~/utils/constants'
import { log } from '~/utils/logging'

const alarmInterval = 15_000
const defaultOpenAIModelID = 'gpt-4o-realtime-preview-2024-10-01'

// Validation schema for User objects
const UserSchema = z.object({
	id: z.string().max(100),
	e2eeId: z.string().max(100).optional(),
	name: z.string().min(1).max(100),
	transceiverSessionId: z.string().optional(),
	raisedHand: z.boolean(),
	speaking: z.boolean(),
	joined: z.boolean(),
	tracks: z.object({
		audio: z.string().optional(),
		audioEnabled: z.boolean().optional(),
		audioUnavailable: z.boolean(),
		video: z.string().optional(),
		videoEnabled: z.boolean().optional(),
		screenshare: z.string().optional(),
		screenShareEnabled: z.boolean().optional(),
	}),
})

/**
 * The ChatRoom Durable Object Class
 *
 * ChatRoom implements a Durable Object that coordinates an
 * individual chat room. Participants connect to the room using
 * WebSockets, and the room broadcasts messages from each participant
 * to all others.
 */
export class ChatRoom extends Server<Env> {
	env: Env
	db: DrizzleD1Database<Record<string, never>> | null
	// Rate limiting: Track message counts per connection
	private messageRateLimiter = new Map<
		string,
		{ count: number; resetTime: number }
	>()

	// static options = { hibernate: true }

	constructor(ctx: DurableObjectState, env: Env) {
		super(ctx, env)
		this.env = env
		this.db = getDb(this)
	}

	// a small typesafe wrapper around connection.send
	sendMessage<M extends ServerMessage>(connection: Connection, message: M) {
		connection.send(JSON.stringify(message))
	}

	async onStart(): Promise<void> {
		const meetingId = await this.getMeetingId()
		log({ eventName: 'onStart', meetingId })
		this.db = getDb(this)
		// TODO: make this a part of partyserver
		// this.ctx.setWebSocketAutoResponse(
		// 	new WebSocketRequestResponsePair(
		// 		JSON.stringify({ type: 'partyserver-ping' }),
		// 		JSON.stringify({ type: 'partyserver-pong' })
		// 	)
		// )
	}

	async onConnect(
		connection: Connection<User>,
		ctx: ConnectionContext
	): Promise<void> {
		// let's start the periodic alarm if it's not already started
		if (!(await this.ctx.storage.getAlarm())) {
			// start the alarm to broadcast state every 30 seconds
			this.ctx.storage.setAlarm(Date.now() + alarmInterval)
		}

		const username = await getUsername(ctx.request, this.env)
		assertNonNullable(username)

		let user = await this.ctx.storage.get<User>(`session-${connection.id}`)
		const foundInStorage = user !== undefined
		if (!foundInStorage) {
			user = {
				id: connection.id,
				name: username,
				joined: false,
				raisedHand: false,
				speaking: false,
				tracks: {
					audioEnabled: false,
					audioUnavailable: false,
					videoEnabled: false,
					screenShareEnabled: false,
				},
			}
		}

		// store the user's data in storage
		await this.ctx.storage.put(`session-${connection.id}`, user)
		await this.ctx.storage.put(`heartbeat-${connection.id}`, Date.now())
		await this.trackPeakUserCount()
		await this.broadcastRoomState()
		const meetingId = await this.getMeetingId()
		log({
			eventName: 'onConnect',
			meetingId,
			foundInStorage,
			connectionId: connection.id,
		})
	}

	async trackPeakUserCount() {
		let meetingId = await this.getMeetingId()
		const meeting = meetingId
			? await this.getMeeting(meetingId)
			: await this.createMeeting()
		await this.cleanupOldConnections()
		if (this.db) {
			if (!meeting) return
			if (meeting.ended !== null) {
				await this.db
					.update(Meetings)
					.set({ ended: null })
					.where(eq(Meetings.id, meeting.id))
			}

			const previousCount = meeting.peakUserCount
			const userCount = (await this.getUsers()).size
			if (userCount > previousCount) {
				await this.db
					.update(Meetings)
					.set({
						peakUserCount: userCount,
					})
					.where(eq(Meetings.id, meeting.id))
			}
		}
		return meetingId
	}

	async getMeetingId() {
		return this.ctx.storage.get<string>('meetingId')
	}

	async createMeeting() {
		const meetingId = crypto.randomUUID()
		await this.ctx.storage.put('meetingId', meetingId)
		log({ eventName: 'startingMeeting', meetingId })
		if (this.db) {
			return this.db
				.insert(Meetings)
				.values({
					id: meetingId,
					peakUserCount: 1,
				})
				.returning()
				.then(([m]) => m)
		}
	}

	async getMeeting(meetingId: string) {
		if (!this.db) return null
		const [meeting] = await this.db
			.select()
			.from(Meetings)
			.where(eq(Meetings.id, meetingId))

		return meeting
	}

	async broadcastMessage(
		message: ServerMessage,
		excludedConnection?: Connection
	) {
		let didSomeoneQuit = false
		const meetingId = await this.getMeetingId()
		const messageAsString = JSON.stringify(message)

		for (const connection of this.getConnections()) {
			try {
				if (excludedConnection && connection === excludedConnection) continue
				connection.send(messageAsString)
			} catch (err) {
				connection.close(1011, 'Failed to broadcast state')
				log({
					eventName: 'errorBroadcastingToUser',
					meetingId,
					connectionId: connection.id,
				})
				await this.ctx.storage.delete(`session-${connection.id}`)
				didSomeoneQuit = true
			}
		}

		if (didSomeoneQuit) {
			// broadcast again to remove the user who quit
			await this.broadcastRoomState()
		}
	}

	async broadcastRoomState() {
		const meetingId = await this.getMeetingId()
		const aiEnabled =
			(await this.ctx.storage.get<boolean>('ai:enabled')) ?? false
		const aiSessionId =
			(await this.ctx.storage.get<string>('ai:sessionId')) ?? undefined
		const aiAudioTrack =
			(await this.ctx.storage.get<string>('ai:trackName')) ?? undefined
		const roomState = {
			type: 'roomState',
			state: {
				meetingId,
				serverVersion: RELEASE ?? 'dev',
				users: [
					...(await this.getUsers()).values(),
					...(aiEnabled
						? [
								{
									id: 'ai',
									name: 'AI',
									joined: true,
									raisedHand: false,
									transceiverSessionId: aiSessionId,
									speaking: false,
									tracks: {
										audioEnabled: true,
										audio: aiSessionId + '/' + aiAudioTrack,
										audioUnavailable: false,
										videoEnabled: false,
										screenShareEnabled: false,
									},
								} satisfies User,
							]
						: []),
				],
			},
		} satisfies ServerMessage
		return this.broadcastMessage(roomState)
	}

	async onClose(
		connection: Connection,
		code: number,
		reason: string,
		wasClean: boolean
	) {
		const meetingId = await this.getMeetingId()
		log({
			eventName: 'onClose',
			meetingId,
			connectionId: connection.id,
			code,
			reason,
			wasClean,
		})
	}

	async onMessage(
		connection: Connection<User>,
		message: WSMessage
	): Promise<void> {
		try {
			// Rate limiting check (10 messages per second)
			const now = Date.now()
			const limit = this.messageRateLimiter.get(connection.id)

			if (!limit || now > limit.resetTime) {
				this.messageRateLimiter.set(connection.id, {
					count: 1,
					resetTime: now + 1000,
				})
			} else {
				limit.count++
				if (limit.count > 10) {
					const meetingId = await this.getMeetingId()
					console.warn('Rate limit exceeded', {
						connectionId: connection.id,
						meetingId,
						count: limit.count,
					})
					connection.close(1008, 'Rate limit exceeded')
					return
				}
			}

			const meetingId = await this.getMeetingId()
			if (typeof message !== 'string') {
				console.warn('Received non-string message')
				return
			}

			// Message size limit (100KB)
			if (message.length > 100000) {
				console.warn('Message too large', {
					connectionId: connection.id,
					size: message.length,
				})
				this.sendMessage(connection, {
					type: 'error',
					error: 'Message too large',
				} satisfies ServerMessage)
				return
			}

			let data: ClientMessage = JSON.parse(message)

			switch (data.type) {
				case 'userLeft': {
					connection.close(1000, 'User left')
					await this.userLeftNotification(connection.id)
					await this.ctx.storage
						.delete(`session-${connection.id}`)
						.catch(() => {
							console.warn(
								`Failed to delete session session-${connection.id} on userLeft`
							)
						})
					await this.ctx.storage
						.delete(`heartbeat-${connection.id}`)
						.catch(() => {
							console.warn(
								`Failed to delete session session-heartbeat-${connection.id} on userLeft`
							)
						})
					log({ eventName: 'userLeft', meetingId, connectionId: connection.id })

					await this.broadcastRoomState()
					break
				}
				case 'userUpdate': {
					// Validate user object before storing
					const validationResult = UserSchema.safeParse(data.user)
					if (!validationResult.success) {
						console.warn('Invalid user object', {
							connectionId: connection.id,
							errors: validationResult.error.errors,
						})
						this.sendMessage(connection, {
							type: 'error',
							error: 'Invalid user data',
						} satisfies ServerMessage)
						break
					}
					this.ctx.storage.put(
						`session-${connection.id}`,
						validationResult.data
					)
					await this.broadcastRoomState()
					break
				}
				case 'callsApiHistoryEntry': {
					const { entry, sessionId } = data
					log({
						eventName: 'clientNegotiationRecord',
						connectionId: connection.id,
						meetingId,
						entry,
						sessionId,
					})
					break
				}
				case 'directMessage': {
					const { to, message } = data
					const fromUser = await this.ctx.storage.get<User>(
						`session-${connection.id}`
					)

					for (const otherConnection of this.getConnections<User>()) {
						if (otherConnection.id === to) {
							this.sendMessage(otherConnection, {
								type: 'directMessage',
								from: fromUser!.name,
								message,
							})
							break
						}
					}
					console.warn(
						`User with id "${to}" not found, cannot send DM from "${fromUser!.name}"`
					)
					break
				}
				case 'muteUser': {
					const user = await this.ctx.storage.get<User>(
						`session-${connection.id}`
					)
					let mutedUser = false
					for (const otherConnection of this.getConnections<User>()) {
						if (otherConnection.id === data.id) {
							const otherUser = await this.ctx.storage.get<User>(
								`session-${data.id}`
							)
							await this.ctx.storage.put(`session-${data.id}`, {
								...otherUser!,
								tracks: {
									...otherUser!.tracks,
									audioEnabled: false,
								},
							})
							this.sendMessage(otherConnection, {
								type: 'muteMic',
							})

							await this.broadcastRoomState()
							mutedUser = true
							break
						}
					}
					if (!mutedUser) {
						console.warn(
							`User with id "${data.id}" not found, cannot mute user from "${user!.name}"`
						)
					}
					break
				}

				case 'partyserver-ping': {
					// do nothing, this should never be received
					console.warn(
						"Received partyserver-ping from client. You shouldn't be seeing this message. Did you forget to enable hibernation?"
					)
					break
				}
				case 'e2eeMlsMessage': {
					// forward as-is
					this.broadcastMessage(data, connection)
					break
				}
				case 'registerE2eeId': {
					const { e2eeId } = data
					const user = await this.ctx.storage.get<User>(
						`session-${connection.id}`
					)

					if (!user) {
						console.warn('registerE2eeId: No user session found', {
							connectionId: connection.id,
							e2eeId,
						})
						break
					}

					// SECURITY: Check if e2eeId is already registered to a different connection
					// Why: Prevents e2eeId hijacking via collision or replay attacks
					const existingMapping = await this.ctx.storage.get<string>(
						`e2ee-mapping-${e2eeId}`
					)

					if (existingMapping && existingMapping !== connection.id) {
						// e2eeId already claimed by different connection
						console.warn(
							'registerE2eeId: e2eeId already registered to different connection',
							{
								connectionId: connection.id,
								e2eeId,
								existingConnectionId: existingMapping,
							}
						)

						// Check if the existing connection is still alive
						const existingUser = await this.ctx.storage.get<User>(
							`session-${existingMapping}`
						)
						const existingHeartbeat = await this.ctx.storage.get<number>(
							`heartbeat-${existingMapping}`
						)
						const isStale =
							!existingUser ||
							!existingHeartbeat ||
							existingHeartbeat + 15000 < Date.now()

						if (!isStale) {
							// Existing connection is still active - reject registration
							this.sendMessage(connection, {
								type: 'error',
								error: 'E2EE identity already in use',
							} satisfies ServerMessage)
							break
						}

						// Existing connection is stale - allow re-registration after cleanup
						console.log('registerE2eeId: Replacing stale e2eeId mapping', {
							connectionId: connection.id,
							e2eeId,
							staleConnectionId: existingMapping,
						})
						await this.ctx.storage.delete(`session-${existingMapping}`)
					}

					// Register or re-register e2eeId
					user.e2eeId = e2eeId
					await this.ctx.storage.put(`session-${connection.id}`, user)
					await this.ctx.storage.put(`e2ee-mapping-${e2eeId}`, connection.id)

					log({
						eventName: 'registerE2eeId',
						connectionId: connection.id,
						e2eeId,
					})
					break
				}
				case 'e2eeReconnectionReset': {
					const { e2eeId } = data

					// SECURITY: Verify that this connection owns the e2eeId being reset
					// Why: Prevents malicious users from triggering removal of other users from E2EE groups
					// Attack scenario: Attacker sends reset for victim's e2eeId → victim kicked from encryption
					const user = await this.ctx.storage.get<User>(
						`session-${connection.id}`
					)

					if (!user || user.e2eeId !== e2eeId) {
						console.warn('e2eeReconnectionReset: Ownership validation failed', {
							connectionId: connection.id,
							requestedE2eeId: e2eeId,
							actualE2eeId: user?.e2eeId,
							userName: user?.name,
						})

						// Send generic error to client (don't reveal validation details)
						this.sendMessage(connection, {
							type: 'error',
							error: 'Invalid operation',
						} satisfies ServerMessage)

						break
					}

					// Ownership verified - proceed with reset
					log({
						eventName: 'e2eeReconnectionReset',
						connectionId: connection.id,
						e2eeId,
					})

					// Broadcast removal with the STABLE E2EE ID so other users can remove from MLS group
					this.broadcastMessage({
						type: 'userLeftNotification',
						id: e2eeId,
					})
					break
				}
				case 'heartbeat': {
					await this.ctx.storage.put(`heartbeat-${connection.id}`, Date.now())
					break
				}
				// AI FEATURES DISABLED - Uncomment to re-enable OpenAI integration
				// case 'disableAi': {
				// 	await this.ctx.storage
				// 		.list({
				// 			prefix: 'ai:',
				// 		})
				// 		.then((map) => {
				// 			for (const key of map.keys()) {
				// 				this.ctx.storage.delete(key)
				// 			}
				// 		})
				// 	this.broadcastRoomState()
				//
				// 	break
				// }
				// case 'enableAi': {
				// 	await this.ctx.storage.put('ai:connectionPending', true)
				// 	await this.ctx.storage.delete('ai:error')
				// 	this.broadcastRoomState()
				//
				// 	try {
				// 		// This session establishes a PeerConnection between Calls and OpenAI.
				// 		// CallsNewSession thirdparty parameter must be true to be able to connect to an external WebRTC server
				// 		const openAiSession = await CallsNewSession(
				// 			this.env.CALLS_APP_ID,
				// 			this.env.CALLS_APP_SECRET,
				// 			this.env.API_EXTRA_PARAMS,
				// 			await this.getMeetingId(),
				// 			true
				// 		)
				// 		const openAiTracksResponse = await openAiSession.NewTracks({
				// 			// No offer is provided so Calls will generate one for us
				// 			tracks: [
				// 				{
				// 					location: 'local',
				// 					trackName: 'ai-generated-voice',
				// 					// Let it know a sendrecv transceiver is wanted to receive this track instead of a recvonly one
				// 					bidirectionalMediaStream: true,
				// 					// Needed to create an appropriate response
				// 					kind: 'audio',
				// 				},
				// 			],
				// 		})
				// 		checkNewTracksResponse(openAiTracksResponse, true)
				//
				// 		invariant(this.env.OPENAI_MODEL_ENDPOINT)
				// 		invariant(this.env.OPENAI_API_TOKEN)
				//
				// 		const params = new URLSearchParams()
				// 		const { voice, instructions } = data
				// 		if (voice) {
				// 			params.set('voice', voice)
				// 		}
				// 		if (instructions) {
				// 			params.set('instructions', instructions)
				// 		}
				//
				// 		params.set(
				// 			'model',
				// 			this.env.OPENAI_MODEL_ID || defaultOpenAIModelID
				// 		)
				//
				// 		// The Calls's offer is sent to OpenAI
				// 		const openaiAnswer = await requestOpenAIService(
				// 			openAiTracksResponse.sessionDescription ||
				// 				({} as SessionDescription),
				// 			this.env.OPENAI_API_TOKEN,
				// 			this.env.OPENAI_MODEL_ENDPOINT,
				// 			params
				// 		)
				//
				// 		console.log('OpenAI answer', openaiAnswer)
				//
				// 		// And the negotiation is completed by setting the answer from OpenAI
				// 		const renegotiationResponse =
				// 			await openAiSession.Renegotiate(openaiAnswer)
				// 		console.log('renegotiationResponse', renegotiationResponse)
				//
				// 		console.log('set ai:sessionId', openAiSession.sessionId)
				// 		await this.ctx.storage.put('ai:sessionId', openAiSession.sessionId)
				// 		await this.ctx.storage.put(
				// 			'ai:trackName',
				// 			openAiTracksResponse.tracks[0].trackName
				// 		)
				// 		await this.ctx.storage.put('ai:enabled', true)
				// 		await this.ctx.storage.put('ai:connectionPending', false)
				// 		this.broadcastRoomState()
				//
				// 		break
				// 	} catch (error) {
				// 		console.error(error)
				// 		await this.ctx.storage.put('ai:connectionPending', false)
				// 		await this.ctx.storage.put(
				// 			'ai:error',
				// 			'Error establishing connection with AI'
				// 		)
				// 		this.broadcastRoomState()
				// 		break
				// 	}
				// }
				// case 'requestAiControl': {
				// 	const userControllingPending = await this.ctx.storage.get<string>(
				// 		'ai:userControlling:pending'
				// 	)
				// 	if (userControllingPending) {
				// 		break
				// 	}
				// 	await this.ctx.storage.put(
				// 		'ai:userControlling:pending',
				// 		connection.id
				// 	)
				// 	try {
				// 		const aiSessionId =
				// 			await this.ctx.storage.get<string>('ai:sessionId')
				// 		invariant(aiSessionId)
				// 		const openAiSession = new CallsSession(
				// 			aiSessionId,
				// 			{
				// 				Authorization: `Bearer ${this.env.CALLS_APP_SECRET}`,
				// 				'Content-Type': 'application/json',
				// 			},
				// 			`https://rtc.live.cloudflare.com/apps/${this.env.CALLS_APP_ID}`
				// 		)
				//
				// 		const { track } = data
				//
				// 		console.log('starting exchangeStepTwo, pulling', {
				// 			session: track.sessionId,
				// 			trackName: track.trackName,
				// 		})
				// 		const exchangeStepTwo = await openAiSession.NewTracks({
				// 			tracks: [
				// 				{
				// 					location: 'remote',
				// 					sessionId: track.sessionId,
				// 					trackName: track.trackName,
				// 					// Let Calls to find out the actual mid value
				// 					mid: `#ai-generated-voice`,
				// 				},
				// 			],
				// 		})
				//
				// 		console.log('exchangeStepTwo result', exchangeStepTwo)
				// 		checkNewTracksResponse(exchangeStepTwo)
				//
				// 		await this.ctx.storage.put('ai:userControlling', connection.id)
				// 		this.broadcastRoomState()
				// 	} finally {
				// 		await this.ctx.storage.delete('ai:userControlling:pending')
				// 	}
				// 	break
				// }
				// case 'relenquishAiControl': {
				// 	await this.ctx.storage.delete('ai:userControlling:pending')
				// 	this.ctx.storage.delete('ai:userControlling')
				// 	this.broadcastRoomState()
				// 	break
				// }
				default: {
					assertNever(data)
					break
				}
			}
		} catch (error) {
			const meetingId = await this.getMeetingId()
			log({
				eventName: 'errorHandlingMessage',
				meetingId,
				connectionId: connection.id,
				error,
			})
			assertError(error)

			// Log full error details server-side for debugging
			// WHY: Full stack traces are essential for debugging but must stay server-side
			log({
				eventName: 'onMessageError',
				error: error.message,
				stack: error.stack,
				connectionId: connection.id,
			})

			// Send safe, generic error to client
			// WHY: Stack traces expose internal file paths, library versions, and implementation details
			// WHY: This information helps attackers map the application structure
			// SECURITY: Never send stack traces to clients in production
			this.sendMessage(connection, {
				type: 'error',
				error:
					'An unexpected error occurred while processing your message. Please try again.',
			} satisfies ServerMessage)
		}
	}

	onError(connection: Connection, error: unknown): void | Promise<void> {
		log({
			eventName: 'onErrorHandler',
			error,
		})
		return this.getMeetingId().then((meetingId) => {
			log({
				eventName: 'onErrorHandlerDetails',
				meetingId,
				connectionId: connection.id,
				error,
			})
			this.broadcastRoomState()
		})
	}

	getUsers() {
		return this.ctx.storage.list<User>({
			prefix: 'session-',
		})
	}

	async endMeeting(meetingId: string) {
		log({ eventName: 'endingMeeting', meetingId })
		if (this.db) {
			// stamp meeting as ended
			await this.db
				.update(Meetings)
				.set({
					ended: sql`CURRENT_TIMESTAMP`,
				})
				.where(eq(Meetings.id, meetingId))
		}
		await this.ctx.storage.deleteAll()
	}

	async userLeftNotification(id: string) {
		// Try to get the stable E2EE ID for this user
		const user = await this.ctx.storage.get<User>(`session-${id}`)

		// SECURITY FIX: Only broadcast E2EE removal for users who were actually joined
		// WHY: Prevents phantom user removal when User B refreshes before clicking Join
		// WHAT: Users with joined=false never entered the E2EE group, so no removal needed
		// IMPACT: Fixes crash where Rust panics trying to remove non-existent user from MLS group
		if (!user || !user.joined) {
			console.log(
				`[E2EE] Skipping userLeft notification for non-joined user: ${id}`
			)
			return // Early return - no notification sent
		}

		// VALIDATION: Only send E2EE notifications if user has e2eeId
		// WHY: User may have joined without E2EE enabled (different browser, disabled feature)
		// WHAT: Check for e2eeId presence before broadcasting to E2EE layer
		// FALLBACK: If no e2eeId, user wasn't in E2EE group anyway
		if (!user.e2eeId) {
			console.log(
				`[E2EE] User ${id} joined but has no e2eeId - E2EE not enabled for this user`
			)
			return // Early return - no E2EE state to clean up
		}

		const notificationId = user.e2eeId // Use stable E2EE ID (never connection ID)

		this.broadcastMessage({
			type: 'userLeftNotification',
			id: notificationId,
		})

		// Clean up e2ee mapping
		await this.ctx.storage.delete(`e2ee-mapping-${user.e2eeId}`)
	}

	async cleanupOldConnections() {
		const meetingId = await this.getMeetingId()
		if (!meetingId) log({ eventName: 'meetingIdNotFoundInCleanup' })
		const now = Date.now()
		const users = await this.getUsers()
		let removedUsers = 0
		const connections = [...this.getConnections()]

		for (const [key, user] of users) {
			const connectionId = key.replace('session-', '')
			const heartbeat = await this.ctx.storage.get<number>(
				`heartbeat-${connectionId}`
			)
			if (heartbeat === undefined || heartbeat + alarmInterval < now) {
				await this.userLeftNotification(connectionId)
				removedUsers++
				await this.ctx.storage.delete(key).catch(() => {
					console.warn(
						`Failed to delete session ${key} in cleanupOldConnections`
					)
				})

				const connection = connections.find((c) => c.id === connectionId)
				if (connection) {
					connection.close(1011)
				}
				log({ eventName: 'userTimedOut', connectionId: user.id, meetingId })
			}
		}

		const activeUserCount = (await this.getUsers()).size

		if (meetingId && activeUserCount === 0) {
			this.endMeeting(meetingId)
		} else if (removedUsers > 0) {
			this.broadcastRoomState()
		}

		return activeUserCount
	}

	async alarm(): Promise<void> {
		const meetingId = await this.getMeetingId()
		log({ eventName: 'alarm', meetingId })
		const activeUserCount = await this.cleanupOldConnections()
		await this.broadcastRoomState()
		if (activeUserCount !== 0) {
			this.ctx.storage.setAlarm(Date.now() + alarmInterval)
		}
	}
}
