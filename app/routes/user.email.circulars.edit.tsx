/*!
 * Copyright © 2023 United States Government as represented by the
 * Administrator of the National Aeronautics and Space Administration.
 * All Rights Reserved.
 *
 * SPDX-License-Identifier: Apache-2.0
 */
import {
  type ActionFunctionArgs,
  type LoaderFunctionArgs,
  redirect,
} from '@remix-run/node'
import { Form, Link, useLoaderData } from '@remix-run/react'
import {
  Button,
  ButtonGroup,
  Fieldset,
  FormGroup,
  Label,
  Select,
  TextInput,
} from '@trussworks/react-uswds'
import { useState } from 'react'

import { eventTypesHumanReadable } from './circulars/circulars.lib'
import type { CircularsEventTypeSubscription } from './user.email/email_circulars.server'
import {
  createEventTypeCircularEmailNotification,
  deleteCircularEmailNotification,
  getEventTypeCircularEmailNotification,
  updateEventTypeCircularEmailNotification,
} from './user.email/email_circulars.server'
import Hint from '~/components/Hint'
import { ReCAPTCHA, verifyRecaptcha } from '~/components/ReCAPTCHA'
import { NestedCheckboxes } from '~/components/nested-checkboxes/NestedCheckboxes'
import { feature } from '~/lib/env.server'
import { getValidEmails } from '~/lib/user.server'
import { useRecaptchaSiteKey } from '~/root'
import type { BreadcrumbHandle } from '~/root/Title'
import type { SEOHandle } from '~/root/seo'
import { getUser } from '~/routes/_auth/user.server'

export const handle: BreadcrumbHandle & SEOHandle = {
  breadcrumb: 'Edit',
  noIndex: true,
}

export async function action({ request }: ActionFunctionArgs) {
  if (!feature('EVENTTYPE')) throw new Response(null, { status: 404 })
  const user = await getUser(request)
  if (!user) throw new Response(null, { status: 403 })
  const data = await request.formData()
  const {
    name,
    recipient,
    intent,
    uuid,
    'g-recaptcha-response': recaptchaResponse,
    ...rest
  } = Object.fromEntries(data)

  if (!(await getValidEmails(user.sub)).some((x) => x.address === recipient))
    throw new Response(null, { status: 403 })

  const eventTypes = Object.keys(rest)

  if (intent !== 'delete') await verifyRecaptcha(recaptchaResponse?.toString())

  switch (intent) {
    case 'create':
      await createEventTypeCircularEmailNotification({
        sub: user.sub,
        name: name.toString(),
        recipient: recipient.toString(),
        created: 0,
        eventTypes,
      })
      break
    case 'update':
      if (!uuid) throw new Response(null, { status: 400 })
      if (uuid == 'all-circulars') {
        // Path to handle updating existing circular subscriptions
        // create as new entry, then delete the old subscription
        await createEventTypeCircularEmailNotification({
          sub: user.sub,
          name: name.toString(),
          recipient: recipient.toString(),
          created: 0,
          eventTypes,
        })
        await deleteCircularEmailNotification(user.sub, user.email)
      } else {
        await updateEventTypeCircularEmailNotification({
          sub: user.sub,
          name: name.toString(),
          recipient: recipient.toString(),
          created: 0,
          uuid: uuid.toString(),
          eventTypes,
        })
      }
      break
    default:
      break
  }

  return redirect('/user/email')
}

export async function loader({ request }: LoaderFunctionArgs) {
  if (!feature('EVENTTYPE')) throw new Response(null, { status: 404 })
  const user = await getUser(request)
  if (!user) throw new Response(null, { status: 403 })
  const { uuid } = Object.fromEntries(new URL(request.url).searchParams)
  let intent = 'create'

  const validEmails = (await getValidEmails(user.sub)) ?? [
    {
      address: user.email,
      verified: true,
    },
  ]
  const email = validEmails.length !== 0 ? validEmails[0].address : user.email

  let notification: CircularsEventTypeSubscription = {
    sub: user.sub,
    name: '',
    recipient: email,
    created: 0,
    eventTypes: [],
  }
  if (uuid != undefined) {
    notification =
      uuid === 'all-circulars'
        ? {
            ...notification,
            name: 'Default Subscription',
            eventTypes: ['all'],
            uuid,
          }
        : await getEventTypeCircularEmailNotification(uuid, user.sub)
    intent = 'update'
  }

  return { notification, intent, validEmails }
}

export default function () {
  const { notification, intent, validEmails } = useLoaderData<typeof loader>()
  const defaultNameValid = Boolean(notification.name)
  const [nameValid, setNameValid] = useState(defaultNameValid)
  const [recaptchaValid, setRecaptchaValid] = useState(!useRecaptchaSiteKey())

  const eventTypes = Object.entries(eventTypesHumanReadable).sort()

  return (
    <Form method="POST" className="tablet:width-mobile-lg">
      <h1>Edit Circular Email Notification</h1>
      <input type="hidden" name="uuid" value={notification.uuid} />
      <Label htmlFor="name">
        Name
        <span title="required" className="usa-label--required">
          *
        </span>
      </Label>
      <TextInput
        autoFocus
        id="name"
        name="name"
        type="text"
        inputSize="small"
        autoCapitalize="off"
        autoCorrect="off"
        defaultValue={notification.name}
        required
        onChange={(e) => setNameValid(Boolean(e.target.value))}
      />
      <Label htmlFor="recipient">
        Recipient
        <span title="required" className="usa-label--required">
          *
        </span>
      </Label>
      <Hint>
        Select from your verified email addresses. New addresses can be added to
        your account on your <a href="/user">profile page</a>.
      </Hint>
      <Select
        id="recipient"
        name="recipient"
        defaultValue={notification.recipient}
      >
        {validEmails.map((item) => (
          <option key={item.address} value={item.address}>
            {item.address}
          </option>
        ))}
      </Select>
      <Label htmlFor="eventTypes">Event Types</Label>
      <Fieldset id="eventTypes">
        <NestedCheckboxes
          nodes={[
            {
              nodes: eventTypes.map(([key, value]) => {
                return {
                  id: key,
                  name: key,
                  label: value.plural,
                  defaultChecked:
                    notification.eventTypes.includes(key) ||
                    notification.eventTypes.includes('all'),
                }
              }),
              id: 'all',
              name: 'all',
              label: 'All Circulars',
              defaultChecked: notification.eventTypes.includes('all'),
            },
          ]}
        />
      </Fieldset>
      <ReCAPTCHA
        onChange={(value) => {
          setRecaptchaValid(Boolean(value))
        }}
      />
      <FormGroup>
        <ButtonGroup>
          <Link
            to=".."
            type="button"
            className="usa-button usa-button--outline"
          >
            Cancel
          </Link>
          <Button
            name="intent"
            value={intent}
            disabled={!(nameValid && recaptchaValid)}
            type="submit"
          >
            {notification.uuid ? 'Update' : 'Save'}
          </Button>
        </ButtonGroup>
      </FormGroup>
    </Form>
  )
}
