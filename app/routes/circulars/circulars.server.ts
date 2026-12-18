/*!
 * Copyright © 2023 United States Government as represented by the
 * Administrator of the National Aeronautics and Space Administration.
 * All Rights Reserved.
 *
 * SPDX-License-Identifier: Apache-2.0
 */
import { tables } from '@architect/functions'
import type { DynamoDB } from '@aws-sdk/client-dynamodb'
import {
  type DynamoDBDocument,
  paginateQuery,
  paginateScan,
} from '@aws-sdk/lib-dynamodb'
import { search as getSearch } from '@nasa-gcn/architect-functions-search'
import {
  DynamoDBAutoIncrement,
  DynamoDBHistoryAutoIncrement,
} from '@nasa-gcn/dynamodb-autoincrement'
import { errors } from '@opensearch-project/opensearch'
import type { Sort } from '@opensearch-project/opensearch/api/_types/_common.js'
import type { Hit } from '@opensearch-project/opensearch/api/_types/_core.search.js'
import type { Search_Request } from '@opensearch-project/opensearch/api/index.js'
import { redirect } from '@remix-run/node'
import memoizee from 'memoizee'
import { dedent } from 'ts-dedent'

import { type User, getUser } from '../_auth/user.server'
import {
  manageSynonymOnVersionUpdates,
  tryInitSynonym,
} from '../synonyms/synonyms.server'
import {
  bodyIsValid,
  eventTypesAreValid,
  formatAuthor,
  formatCircularText,
  formatIsValid,
  parseEventFromSubject,
  parseEventTypeFromSubject,
  subjectIsValid,
} from './circulars.lib'
import type {
  Circular,
  CircularChangeRequest,
  CircularChangeRequestKeys,
  CircularMetadata,
} from './circulars.lib'
import type { EmailSubscription } from '~/lib/email.server'
import { sendEmail, sendEmailBulk } from '~/lib/email.server'
import { feature, origin } from '~/lib/env.server'
import { truncateJsonMaxBytes } from '~/lib/utils'
import { closeZendeskTicket } from '~/lib/zendesk.server'

// A type with certain keys required.
type Require<T, K extends keyof T> = Omit<T, K> & Required<Pick<T, K>>

export const submitterGroup = 'gcn.nasa.gov/circular-submitter'
export const moderatorGroup = 'gcn.nasa.gov/circular-moderator'

export type CircularsEventTypeSubscriptions = EmailSubscription & {
  eventTypes: EventTypePreference[]
}

type EventTypePreference = {
  uuid: string // Id linking to the EmailSubscription's UUID
  eventType: string
  ignore: boolean
}
const fromName = 'GCN Circulars'

const getDynamoDBAutoIncrement = memoizee(
  async function () {
    const db = await tables()
    const doc = db._doc as unknown as DynamoDBDocument

    const tableName = db.name('circulars')
    const counterTableName = db.name('auto_increment_metadata')
    const dangerously =
      (await (db._db as unknown as DynamoDB).config.endpoint?.())?.hostname ==
      'localhost'

    return new DynamoDBAutoIncrement({
      doc,
      counterTableName,
      counterTableKey: { tableName: 'circulars' },
      tableName,
      attributeName: 'circularId',
      initialValue: 1,
      dangerously,
    })
  },
  { promise: true }
)

async function getDynamoDBVersionAutoIncrement(circularId: number) {
  const db = await tables()
  const doc = db._doc as unknown as DynamoDBDocument
  const counterTableName = db.name('circulars')
  const tableName = db.name('circulars_history')
  const dangerously =
    (await (db._db as unknown as DynamoDB).config.endpoint?.())?.hostname ==
    'localhost'

  return new DynamoDBHistoryAutoIncrement({
    doc,
    counterTableName,
    counterTableKey: { circularId },
    attributeName: 'version',
    tableName,
    initialValue: 1,
    dangerously,
  })
}

/** convert a date in format mm-dd-yyyy (or YYYY-MM_DD) to ms since 01/01/1970 */
function parseDate(date?: string) {
  return date ? new Date(date).getTime() : NaN
}

/** take input string and return start/end times based on string value */
function fuzzyTimeRange(fuzzyTime?: string) {
  const now = Date.now()
  switch (fuzzyTime) {
    case 'now': // current time
      return now
    case 'hour': // 1 hour ago
      return now - 3600000
    case 'today': // 00:00:00 of same day
      return new Date().setHours(0, 0, 0, 0)
    case 'day': // 24 hours ago
      return now - 86400000
    case 'week': // 7 days ago
      return now - 86400000 * 7
    case 'month': // 30 days ago
      return now - 86400000 * 30
    case 'year': // 365 days ago
      return now - 86400000 * 365
    case 'mtd': // month to date
      return new Date(
        new Date().getFullYear(),
        new Date().getMonth(),
        1
      ).getTime()
    case 'ytd': // year to date
      return new Date(new Date().getFullYear(), 0).getTime()
    default:
      return NaN
  }
}

function getValidDates(startDate?: string, endDate?: string) {
  const startTimestamp = fuzzyTimeRange(startDate) || parseDate(startDate)
  const endTimestamp = fuzzyTimeRange(endDate) || parseDate(endDate) + 86400000
  return [startTimestamp, endTimestamp]
}

export async function search({
  query,
  page,
  limit,
  startDate,
  endDate,
  eventTypes,
  eventTypesLogic = 'OR',
  eventTypesExclude,
  resolvedEventType,
  sort,
}: {
  query?: string
  page?: number
  limit?: number
  startDate?: string
  endDate?: string
  eventTypes?: string[]
  eventTypesLogic?: 'AND' | 'OR'
  eventTypesExclude?: string[]
  resolvedEventType?: string
  sort?: string
}): Promise<{
  items: CircularMetadata[]
  totalPages: number
  totalItems: number
  queryFallback: boolean
}> {
  const client = await getSearch()

  let queryFallback = false

  const [startTime, endTime] = getValidDates(startDate, endDate)

  const sortObj: Sort =
    sort === 'relevance' && query
      ? {}
      : {
          circularId: {
            order: 'desc',
          },
        }

  const queryObj = query
    ? {
        [queryFallback ? 'multi_match' : 'query_string']: {
          query,
          fields: ['submitter', 'subject', 'body'],
          ...(queryFallback ? {} : { lenient: true }),
        },
      }
    : undefined

  const filterConditions: any[] = [
    {
      range: {
        createdOn: {
          gte: startTime,
          lte: endTime,
        },
      },
    },
  ]

  if (feature('EVENTTYPE') && resolvedEventType) {
    filterConditions.push({
      term: { 'eventType.keyword': resolvedEventType },
    })
  }

  if (
    feature('EVENTTYPE') ||
    (eventTypes && eventTypes.length > 0) ||
    (eventTypesExclude && eventTypesExclude.length > 0)
  ) {
    if (eventTypes && (eventTypes.length ?? 0) > 0) {
      if (eventTypesLogic === 'AND') {
        filterConditions.push({
          bool: {
            must: eventTypes.map((type) => ({
              term: { 'eventType.keyword': type },
            })),
          },
        })
      } else {
        filterConditions.push({
          terms: {
            'eventType.keyword': eventTypes,
          },
        })
      }
    }

    if (eventTypesExclude && eventTypesExclude.length > 0) {
      filterConditions.push({
        bool: {
          must_not: {
            terms: {
              'eventType.keyword': eventTypesExclude,
            },
          },
        },
      })
    }
  }

  const searchBody: Search_Request = {
    index: 'circulars',
    body: {
      query: {
        bool: {
          must: queryObj,
          filter: filterConditions,
        },
      },
      fields: ['subject'],
      _source: false,
      sort: sortObj,
      from: page && limit && page * limit,
      size: limit,
      track_total_hits: true,
    },
  }

  let searchResult
  try {
    searchResult = await client.search(searchBody)
  } catch (error) {
    if (
      error instanceof errors.ResponseError &&
      error.message.includes('Failed to parse query')
    ) {
      if (
        !searchBody.body ||
        !searchBody.body.query ||
        !searchBody.body.query.bool
      ) {
        throw new Response(null, { status: 500 })
      }
      searchBody.body.query.bool.must = {
        multi_match: {
          query: query ?? '',
          fields: ['submitter', 'subject', 'body'],
        },
      }
      searchResult = await client.search(searchBody)
      queryFallback = true
    } else {
      throw error
    }
  }

  const totalItems: number =
    typeof searchResult.body.hits.total == 'number'
      ? searchResult.body.hits.total
      : (searchResult.body.hits.total?.value ?? 0)

  const items = searchResult.body.hits.hits.map((x: Hit) => {
    return { circularId: Number(x._id), subject: x.fields?.subject }
  })

  const totalPages = limit ? Math.ceil(totalItems / limit) : 1

  return { items, totalPages, totalItems, queryFallback }
}

/** Get a circular by ID. */
export async function get(
  circularId: number,
  version?: number
): Promise<Circular> {
  if (isNaN(circularId) || (version !== undefined && isNaN(version)))
    throw new Response(null, { status: 404 })
  const circularVersions = await getDynamoDBVersionAutoIncrement(circularId)
  const result = await circularVersions.get(version)
  if (!result)
    throw new Response(null, {
      status: 404,
    })
  return result as Circular
}

/** Check if a Circular exists by ID. */
export async function exists(circularId: number): Promise<boolean> {
  const db = await tables()
  const doc = db._doc as unknown as DynamoDBDocument
  const result = await doc.get({
    TableName: db.name('circulars'),
    Key: { circularId },
    ProjectionExpression: 'circularId',
  })
  return Boolean(result.Item)
}

/** Find the next or previous circular by ID.
 * Returns false if no circular is found.
 * Checks for 10 circulars in the given direction.
 * Iterates by 0.5 to account for non-integer circular IDs.
 */
export async function findAdjacentCircular(
  circularId: number,
  direction: 'next' | 'previous'
): Promise<number | false> {
  const increment = direction === 'next' ? 0.5 : -0.5
  let nextCircular = circularId + increment
  for (let i = 0; i < 10; i++) {
    if (await exists(nextCircular)) {
      return nextCircular
    }
    nextCircular += increment
  }
  return false
}

/** Delete a circular by ID.
 * Throws an HTTP error if:
 *  - The current user is not signed in
 *  - The current user is not in the moderator group
 */
export async function remove(circularId: number, request: Request) {
  const user = await getUser(request)
  if (!user?.groups.includes('gcn.nasa.gov/circular-moderator'))
    throw new Response('User is not a moderator', {
      status: 403,
    })

  const circularVersionsAutoIncrement =
    await getDynamoDBVersionAutoIncrement(circularId)
  await circularVersionsAutoIncrement.delete()
}

/**
 * Adds a new entry into the GCN Circulars table WITHOUT authentication
 */
export async function putRaw(
  item: Require<Omit<Circular, 'createdOn' | 'circularId'>, 'submittedHow'> & {
    eventType?: string[]
  }
): Promise<Circular> {
  const autoincrement = await getDynamoDBAutoIncrement()
  const createdOn = Date.now()
  const circularId = await autoincrement.put({ createdOn, ...item })
  return { ...item, createdOn, circularId }
}

/**
 * Adds a new entry into the GCN Circulars table
 *
 * Throws an HTTP error if:
 *  - The current user is not signed in, verified by the class's #sub and #groups properties
 *  - The current user is not in the submitters group
 *  - Body or Subject are blank
 * @param body - main content of the Circular
 * @param subject - the title/subject line of the Circular
 */
export async function put(
  item: Require<
    Omit<
      Circular,
      'sub' | 'submitter' | 'createdOn' | 'circularId' | 'eventId' | 'eventType'
    >,
    'submittedHow'
  >,
  user?: User
) {
  if (!user?.groups.includes(submitterGroup))
    throw new Response('User is not in the submitters group', {
      status: 403,
    })

  validateCircular(item)

  const circular: Parameters<typeof putRaw>[0] = {
    sub: user.sub,
    submitter: formatAuthor(user),
    ...item,
  }

  const eventId = parseEventFromSubject(item.subject)
  if (eventId) circular.eventId = eventId
  const eventTypes = parseEventTypeFromSubject(item.subject)
  if (eventTypes) circular.eventType = eventTypes
  const result = await putRaw(circular)
  if (eventId) await tryInitSynonym(eventId, result.createdOn)
  return result
}

export async function circularRedirect(query: string) {
  const validCircularSearchStyles =
    /^\s*(?:GCN)?\s*(?:CIRCULAR)?\s*(-?\d+(?:\.\d)?)\s*$/i
  const circularId = parseFloat(
    validCircularSearchStyles.exec(query)?.[1] || ''
  )
  if (!isNaN(circularId)) {
    const db = await tables()
    const result = await db.circulars.get({ circularId })
    if (!result) return
    const circularURL = `/circulars/${circularId}`
    throw redirect(circularURL)
  }
}

export async function putVersion(
  circular: Omit<Circular, 'createdOn' | 'submitter' | 'submittedHow'> & {
    createdOn?: number
  },
  user?: User
): Promise<number> {
  validateCircular(circular)
  if (!user?.groups.includes(moderatorGroup))
    throw new Response('User is not a moderator', {
      status: 403,
    })
  const circularVersionsAutoIncrement = await getDynamoDBVersionAutoIncrement(
    circular.circularId
  )

  // Need to be retrieved otherwise will be absent in latest version
  const oldCircular = await get(circular.circularId)

  const newCircularVersion = {
    ...oldCircular,
    ...circular,
    editedBy: formatAuthor(user),
    editedOn: Date.now(),
  }

  validateCircular(newCircularVersion)

  const newVersionNumber =
    await circularVersionsAutoIncrement.put(newCircularVersion)

  await manageSynonymOnVersionUpdates(
    newCircularVersion.createdOn,
    oldCircular.createdOn,
    newCircularVersion.eventId,
    oldCircular.eventId
  )

  return newVersionNumber
}

/**
 * Gets all entries in circulars_history for a given circularId
 * @param circularId
 * @returns an array of previous versions of a Circular sorted by version
 */
export async function getVersions(circularId: number): Promise<number[]> {
  if (isNaN(circularId)) throw new Response(null, { status: 404 })
  const circularVersionsAutoIncrement =
    await getDynamoDBVersionAutoIncrement(circularId)
  return await circularVersionsAutoIncrement.list()
}

/**
 * Creates a set of changes in circulars_change_requests for users
 * who do not have moderator permissions
 *
 * Throws an HTTP error if:
 *  - The subject is invalid
 *  - The body is invalid
 *  - The user is not signed in
 *
 * @param circularId
 * @param body
 * @param subject
 * @param request
 */
export async function createChangeRequest(
  item: Omit<
    Circular,
    | 'sub'
    | 'submittedHow'
    | 'bibcode'
    | 'editedBy'
    | 'version'
    | 'editedOn'
    | 'submitter'
    | 'createdOn'
  > & { submitter?: string; createdOn?: number; zendeskTicketId: number },
  user?: User
) {
  validateCircular(item)
  if (!user)
    throw new Response('User is not signed in', {
      status: 403,
    })
  if (
    !user.groups.includes(submitterGroup) &&
    !user.groups.includes(moderatorGroup)
  )
    throw new Response(null, { status: 403 })
  const requestor = formatAuthor(user)
  const db = await tables()
  const circular = (await db.circulars.get({
    circularId: item.circularId,
  })) as Circular
  await db.circulars_change_requests.put({
    ...item,
    requestorSub: user.sub,
    requestorEmail: user.email,
    requestor,
    createdOn: item.createdOn ?? circular.createdOn,
    submitter: item.submitter ?? circular.submitter,
  })

  await sendEmail({
    to: [user.email],
    fromName: 'GCN Circulars',
    subject: 'GCN Circulars Change Request: Received',
    body: dedent`Your change request has been created for GCN Circular ${item.circularId}.

    You will receive another email when your request has been reviewed.`,
  })
}

/**
 * Get all pending change requests
 * @returns
 */
export async function getChangeRequests(): Promise<CircularChangeRequest[]> {
  const db = await tables()
  const client = db._doc as unknown as DynamoDBDocument
  const TableName = db.name('circulars_change_requests')

  const pages = paginateScan({ client }, { TableName })
  const changeRequests: CircularChangeRequest[] = []
  for await (const page of pages) {
    const newRequests = page.Items as CircularChangeRequest[]
    if (newRequests) changeRequests.push(...newRequests)
  }

  return changeRequests
}

/**
 * Verifies the current user and deletes a specific change request.
 *
 * Throws an HTTP error if:
 *  - The current user is not signed in
 *  - The current user is not the same as the user who requested
 *    the changed, OR the current user is not a moderator
 *
 * @param circularId
 * @param requestorSub
 * @param user
 */
export async function deleteChangeRequest(
  circularId: number,
  requestorSub: string,
  user: User
): Promise<void> {
  if (!user) throw new Response(null, { status: 403 })
  if (requestorSub !== user.sub && !user.groups.includes(moderatorGroup))
    throw new Response(
      'Change requests may only be deleted by the user that submitted them or moderators',
      { status: 403 }
    )

  const changeRequest = await getChangeRequest(circularId, requestorSub)
  const requestorEmail = changeRequest.requestorEmail
  await deleteChangeRequestRaw(circularId, requestorSub)
  await sendEmail({
    to: [requestorEmail],
    fromName: 'GCN Circulars',
    subject: 'GCN Circulars Change Request: Rejected',
    body: dedent`Your change request has been rejected for GCN Circular ${circularId}.

    View the Circular at ${origin}/circulars/${circularId}`,
  })
}

export async function bulkDeleteChangeRequests(
  changeRequests: CircularChangeRequestKeys[],
  user: User
) {
  await Promise.all(
    changeRequests.map((x) =>
      deleteChangeRequest(x.circularId, x.requestorSub, user)
    )
  )
}

/**
 * Delete a specific change request
 * @param circularId
 */
async function deleteChangeRequestRaw(
  circularId: number,
  requestorSub: string
) {
  const db = await tables()
  await db.circulars_change_requests.delete({
    circularId,
    requestorSub,
  })
}

/**
 * Applies the change request on behalf of the original author. This
 * method creates a new version and deletes the change
 * request once completed
 *
 * Throws an HTTP error if:
 *  - The current user is not a moderator
 *
 * @param circularId
 * @param user
 */
export async function approveChangeRequest(
  circularId: number,
  requestorSub: string,
  user: User,
  redistribute: boolean
) {
  if (!user?.groups.includes(moderatorGroup))
    throw new Response('User is not in the moderators group', {
      status: 403,
    })

  const changeRequest = await getChangeRequest(circularId, requestorSub)
  const circular = await get(circularId)
  const autoincrementVersion = await getDynamoDBVersionAutoIncrement(circularId)

  const newVersion = {
    ...circular,
    body: changeRequest.body,
    subject: changeRequest.subject,
    editedBy: `${formatAuthor(user)} on behalf of ${changeRequest.requestor}`,
    editedOn: Date.now(),
    format: changeRequest.format,
    submitter: changeRequest.submitter,
    createdOn: changeRequest.createdOn ?? circular.createdOn, // This is temporary while there are some requests without this property
    eventId: changeRequest.eventId || undefined,
    eventType: changeRequest.eventType,
  }

  await autoincrementVersion.put(newVersion)
  const promises = [
    deleteChangeRequestRaw(circularId, requestorSub),
    sendEmail({
      to: [changeRequest.requestorEmail],
      fromName: 'GCN Circulars',
      subject: 'GCN Circulars Change Request: Approved',
      body: dedent`Your change request has been approved for GCN Circular ${changeRequest.circularId}.

    View the Circular at ${origin}/circulars/${changeRequest.circularId}`,
    }),
  ]

  if (redistribute) promises.push(send(newVersion))

  if (changeRequest.zendeskTicketId)
    promises.push(closeZendeskTicket(changeRequest.zendeskTicketId))

  await Promise.all(promises)

  await manageSynonymOnVersionUpdates(
    newVersion.createdOn,
    circular.createdOn,
    newVersion.eventId,
    circular.eventId
  )
}

/**
 * Gets the change request for a given circular
 * @param circularId
 * @param requestorSub
 * @returns
 */
export async function getChangeRequest(
  circularId: number,
  requestorSub: string
) {
  const db = await tables()
  const changeRequest = (await db.circulars_change_requests.get({
    circularId,
    requestorSub,
  })) as CircularChangeRequest

  if (!changeRequest)
    throw new Response('No change request found', { status: 404 })
  return changeRequest
}

export function validateCircular({
  body,
  subject,
  format,
  eventType,
}: Pick<Circular, 'body' | 'subject' | 'format' | 'eventType'>) {
  if (!subjectIsValid(subject))
    throw new Response('subject is invalid', { status: 400 })
  if (!bodyIsValid(body)) throw new Response('body is invalid', { status: 400 })
  if (!(format === undefined || formatIsValid(format)))
    throw new Response('format is invalid', { status: 400 })
  if (!eventTypesAreValid(eventType))
    throw new Response('event types are invalid', { status: 400 })
}

async function getEmails() {
  const db = await tables()
  const client = db._doc as unknown as DynamoDBDocument
  const TableName = db.name('circulars_subscriptions')
  const pages = paginateScan(
    { client },
    { AttributesToGet: ['email'], TableName }
  )
  const emails: string[] = []
  for await (const page of pages) {
    const newEmails = page.Items?.map(({ email }) => email)
    if (newEmails) emails.push(...newEmails)
  }
  return emails
}

async function getLegacyEmails() {
  const db = await tables()
  const client = db._doc as unknown as DynamoDBDocument
  const TableName = db.name('legacy_users')
  const pages = paginateQuery(
    { client },
    {
      IndexName: 'legacyReceivers',
      KeyConditionExpression: 'receive = :receive',
      ExpressionAttributeValues: {
        ':receive': 1,
      },
      ProjectionExpression: 'email',
      TableName,
    }
  )
  const emails: string[] = []
  for await (const page of pages) {
    const newEmails = page.Items?.map(({ email }) => email)
    if (newEmails) emails.push(...newEmails)
  }
  return emails
}

export async function send(circular: Circular) {
  const [emails, legacyEmails] = await Promise.all([
    getEmails(),
    getLegacyEmails(),
  ])
  const to = [...emails, ...legacyEmails]

  await sendBulkCircularsTo(circular, to)
}

async function sendBulkCircularsTo(circular: Circular, to: string[]) {
  // There is a limit of 262144 bytes for the Amazon SES API's TemplateData argument.
  // See https://docs.aws.amazon.com/ses/latest/APIReference-V2/API_Template.html#SES-Type-Template-TemplateData
  const { text, truncated } = truncateJsonMaxBytes(
    formatCircularText(circular),
    200_000
  )

  await sendEmailBulk({
    fromName,
    to,
    subject: circular.subject,
    body: `${text}${truncated ? '...\n\n\nThis message was truncated. View the full' : '\n\n\nView this'} GCN Circular online at ${origin}/circulars/${
      circular.circularId
    }.`,
    topic: 'circulars',
  })
}

export async function sendEventTypedEmails(circular: Circular) {
  if (circular.eventType) {
    const to = await getEmailsForEventTypes(circular.eventType)
    await sendBulkCircularsTo(circular, to)
  }
}

export async function createEventTypeBasedCircularEmailSubscription(
  item: CircularsEventTypeSubscriptions
) {
  const created = Date.now()
  const uuid = crypto.randomUUID()

  const db = await tables()
  const main = db.circular_eventType_email.put({
    sub: item.sub,
    uuid,
    name: item.name,
    created,
    eventNames: item.eventTypes,
    recipient: item.recipient,
  })
  const subscriptionPromises = item.eventTypes.map((prefernce) =>
    db.circular_eventType_email_subscriptions.put({
      uuid,
      eventType: prefernce.eventType,
      recipient: item.recipient,
      ignore: prefernce.ignore,
    })
  )

  await Promise.all([main, ...subscriptionPromises])
}

/**
 * Given a list of eventType strings from a circular, retrieve addresses from users
 * who have created notification sets that include this event type. If the type is
 * included, but marked as ignored, that set will not be included.
 * @param eventType
 * @returns
 */
export async function getEmailsForEventTypes(
  eventTypes: string[]
): Promise<string[]> {
  const db = await tables()
  const client = db._doc as unknown as DynamoDBDocument
  const TableName = db.name('circular_eventType_email_subscriptions')
  const pages = paginateScan(
    { client },
    {
      TableName,
      ProjectionExpression: '#uuid, recipient, eventType, #ignore',
      ExpressionAttributeNames: {
        '#uuid': 'uuid',
        '#ignore': 'ignore',
      },
    }
  )

  const preferences: (EventTypePreference & { recipient: string })[] = []
  const ignoredUuids = new Set<string>()

  for await (const page of pages) {
    if (page.Items) {
      const items = page.Items as (EventTypePreference & {
        recipient: string
      })[]
      for (const item of items) {
        preferences.push(item)
        if (item.ignore && eventTypes.includes(item.eventType)) {
          ignoredUuids.add(item.uuid)
        }
      }
    }
  }

  return preferences
    .filter((item) => !ignoredUuids.has(item.uuid))
    .map((item) => item.recipient)
}
