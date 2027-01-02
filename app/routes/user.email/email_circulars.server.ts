/*!
 * Copyright © 2023 United States Government as represented by the
 * Administrator of the National Aeronautics and Space Administration.
 * All Rights Reserved.
 *
 * SPDX-License-Identifier: Apache-2.0
 */
import { tables } from '@architect/functions'

import type { EmailSubscription } from '~/lib/email.server'

export type CircularsEventTypeSubscription = EmailSubscription & {
  eventTypes: string[]
}
export type EventTypePreference = {
  uuid: string // Id linking to the EmailSubscription's UUID
  eventType: string
  // ignore: boolean
}

export async function createCircularEmailNotification(
  sub: string,
  email: string
) {
  const created = Date.now()
  const db = await tables()
  await db.circulars_subscriptions.put({
    sub,
    email,
    created,
  })
}

export async function getUsersCircularSubmissionStatus(sub: string) {
  const db = await tables()
  const results = await db.circulars_subscriptions.query({
    IndexName: 'circularsSubscriptionsBySub',
    KeyConditionExpression: '#sub = :sub',
    ExpressionAttributeNames: {
      '#sub': 'sub',
      '#created': 'created',
      '#email': 'email',
    },
    ExpressionAttributeValues: {
      ':sub': sub,
    },
    ProjectionExpression: '#created, #email',
  })
  return results.Items.length > 0
}

export async function getCircularEmailNotification(sub: string) {
  const db = await tables()
  const results = await db.circulars_subscriptions.query({
    IndexName: 'circularsSubscriptionsBySub',
    KeyConditionExpression: '#sub = :sub',
    ExpressionAttributeNames: {
      '#sub': 'sub',
      '#uuid': 'uuid',
      '#created': 'created',
      '#recipient': 'recipient',
    },
    ExpressionAttributeValues: {
      ':sub': sub,
    },
    ProjectionExpression: '#uuid, #created, #name, #recipient',
  })
  return results.Items.length ? results.Items[0] : []
}

export async function deleteCircularEmailNotification(
  sub: string,
  email: string
) {
  const db = await tables()
  await db.circulars_subscriptions.delete({
    sub,
    email,
  })
}

// Event Typed Email Functions

export async function createEventTypeCircularEmailNotification(
  item: CircularsEventTypeSubscription
) {
  const created = Date.now()
  const uuid = crypto.randomUUID()

  const db = await tables()

  const allEvents = item.eventTypes.includes('all')

  const main = db.circular_eventType_email.put({
    sub: item.sub,
    uuid,
    name: item.name,
    created,
    eventTypes: allEvents ? ['all'] : item.eventTypes,
    recipient: item.recipient,
  })
  const subscriptionPromises = item.eventTypes.map((eventType) =>
    db.circular_eventType_email_subscriptions.put({
      uuid,
      eventType,
      recipient: item.recipient,
    })
  )

  await Promise.all([main, ...subscriptionPromises])
}

export async function getEventTypeCircularEmailNotifications(sub: string) {
  const db = await tables()
  const results = await db.circular_eventType_email.query({
    KeyConditionExpression: '#sub = :sub',
    ProjectionExpression: '#name, #uuid, #created, #eventTypes, #recipient',
    ExpressionAttributeNames: {
      '#sub': 'sub',
      '#uuid': 'uuid',
      '#name': 'name',
      '#created': 'created',
      '#eventTypes': 'eventTypes',
      '#recipient': 'recipient',
    },
    ExpressionAttributeValues: {
      ':sub': sub,
    },
  })
  const items = results.Items as CircularsEventTypeSubscription[]
  items.sort((a, b) => a.created - b.created)
  return items
}

export async function getEventTypeCircularEmailNotification(
  uuid: string,
  sub: string
) {
  const db = await tables()
  const item = (await db.circular_eventType_email.get({
    sub,
    uuid,
  })) as CircularsEventTypeSubscription
  if (!item) throw new Response(null, { status: 404 })
  return item
}

export async function updateEventTypeCircularEmailNotification(
  item: CircularsEventTypeSubscription & { uuid: string }
) {
  const db = await tables()
  await db.circular_eventType_email.update({
    Key: { sub: item.sub, uuid: item.uuid },
    UpdateExpression:
      'set #name = :name, #recipient = :recipient, #eventTypes = :eventTypes',
    ExpressionAttributeNames: {
      '#name': 'name',
      '#recipient': 'recipient',
      '#eventTypes': 'eventTypes',
    },
    ExpressionAttributeValues: {
      ':name': item.name,
      ':recipient': item.recipient,
      ':eventTypes': item.eventTypes,
    },
  })
  const subs = await db.circular_eventType_email_subscriptions.query({
    KeyConditionExpression: '#uuid = :uuid',
    ExpressionAttributeNames: {
      '#uuid': 'uuid',
    },
    ExpressionAttributeValues: {
      ':uuid': item.uuid,
    },
  })
  await Promise.all(
    subs.Items.map((sub) => {
      return db.circular_eventType_email_subscriptions.delete({
        uuid: item.uuid,
        eventType: sub.eventType,
      })
    })
  )
  await Promise.all(
    item.eventTypes.map((eventType) =>
      db.circular_eventType_email_subscriptions.put({
        recipient: item.recipient,
        eventType,
        uuid: item.uuid,
      })
    )
  )
}

export async function deleteEventTypeCircularEmailNotification(
  sub: string,
  uuid: string
) {
  const db = await tables()
  await db.circular_eventType_email.delete({ sub, uuid })
  const subs = await db.circular_eventType_email_subscriptions.query({
    KeyConditionExpression: '#uuid = :uuid',
    ExpressionAttributeNames: {
      '#uuid': 'uuid',
    },
    ExpressionAttributeValues: {
      ':uuid': uuid,
    },
  })
  await Promise.all(
    subs.Items.map((item) =>
      db.circular_eventType_email_subscriptions.delete({
        uuid,
        eventType: item.eventType,
      })
    )
  )
}
