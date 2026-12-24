/*!
 * Copyright © 2023 United States Government as represented by the
 * Administrator of the National Aeronautics and Space Administration.
 * All Rights Reserved.
 *
 * SPDX-License-Identifier: Apache-2.0
 */
import type { ActionFunctionArgs, LoaderFunctionArgs } from '@remix-run/node'
import {
  json,
  useActionData,
  useLoaderData,
  useRouteError,
  useSearchParams,
} from '@remix-run/react'
import { Alert } from '@trussworks/react-uswds'
import clamp from 'lodash/clamp'
import { useId, useState } from 'react'

import {
  circularRedirect,
  createChangeRequest,
  get,
  getChangeRequest,
  getChangeRequests,
  moderatorGroup,
  put,
  putVersion,
  remove,
  search,
} from '../circulars/circulars.server'
import ArchiveHeader from './ArchiveHeader'
import ArchiveIndex from './ArchiveIndex'
import SynonymGroupIndex from './SynonymGroupIndex'
import PaginationSelectionFooter from '~/components/pagination/PaginationSelectionFooter'
import { origin } from '~/lib/env.server'
import { getCanonicalUrlHeaders } from '~/lib/headers.server'
import { getFormDataString } from '~/lib/utils'
import { postZendeskRequest } from '~/lib/zendesk.server'
import { getUser } from '~/routes/_auth/user.server'
import {
  type CircularFormat,
  type CircularMetadata,
  circularFormats,
  eventTypeIsValid,
} from '~/routes/circulars/circulars.lib'
import type { SynonymGroup } from '~/routes/synonyms/synonyms.lib'
import { searchSynonymsByEventId } from '~/routes/synonyms/synonyms.server'

export async function loader({ request: { url } }: LoaderFunctionArgs) {
  const { searchParams } = new URL(url)
  const query = searchParams.get('query') || undefined
  const view = searchParams.get('view') || 'index'
  const isGroupView = view === 'group'

  if (query && view === 'index') {
    await circularRedirect(query)
  }

  const startDate = searchParams.get('startDate') || undefined
  const endDate = searchParams.get('endDate') || undefined
  const eventTypes = searchParams.getAll('eventTypes').filter(eventTypeIsValid)
  const eventTypesExclude = searchParams
    .getAll('eventTypesExclude')
    .filter(eventTypeIsValid)
  const eventTypesLogic =
    searchParams.get('eventTypesLogic') === 'AND' ? 'AND' : 'OR'
  const page = parseInt(searchParams.get('page') || '1')
  const limit = clamp(parseInt(searchParams.get('limit') || '100'), 1, 100)
  const sort = searchParams.get('sort') || 'circularId'
  const searchFunction = view != 'group' ? search : searchSynonymsByEventId
  const results = await searchFunction({
    query,
    page: page - 1,
    limit,
    startDate,
    endDate,
    eventTypes,
    eventTypesLogic,
    eventTypesExclude,
    sort,
  })
  const requestedChangeCount = (await getChangeRequests()).length

  return json(
    {
      page,
      ...results,
      requestedChangeCount,
      limit,
      isGroupView,
    },
    { headers: getCanonicalUrlHeaders(new URL(`/circulars`, origin)) }
  )
}

export async function action({ request }: ActionFunctionArgs) {
  const data = await request.formData()
  const body = getFormDataString(data, 'body')
  const subject = getFormDataString(data, 'subject')
  const intent = getFormDataString(data, 'intent')
  const format = getFormDataString(data, 'format') as CircularFormat | undefined
  const eventId = getFormDataString(data, 'eventId') || undefined
  const eventType = data.getAll('eventTypes').map((value) => value.toString())
  if (format && !circularFormats.includes(format)) {
    throw new Response('Invalid format', { status: 400 })
  }
  if (!body || !subject)
    throw new Response('Body and subject are required', { status: 400 })
  const user = await getUser(request)
  const circularId = getFormDataString(data, 'circularId')
  let newCircular
  const props = {
    body,
    subject,
    eventId,
    eventType,
    ...(format ? { format } : {}),
  }

  switch (intent) {
    case 'delete':
      if (circularId === undefined)
        throw new Response('circularId is required', { status: 400 })
      await remove(parseFloat(circularId), request)
      newCircular = { circularId: parseFloat(circularId), subject }
      break
    case 'correction':
      if (circularId === undefined)
        throw new Response('circularId is required', { status: 400 })

      if (!user?.email) throw new Response(null, { status: 403 })
      const name = user.name ?? user.email
      let submitter
      if (user.groups.includes(moderatorGroup)) {
        submitter = getFormDataString(data, 'submitter')
        if (!submitter) throw new Response(null, { status: 400 })
      }

      let zendeskTicketId: number | undefined

      try {
        zendeskTicketId = (
          await getChangeRequest(parseFloat(circularId), user.sub)
        ).zendeskTicketId
      } catch (err) {
        if (!(err instanceof Response && err.status === 404)) throw err
      }

      if (!zendeskTicketId) {
        zendeskTicketId = await postZendeskRequest({
          requester: { name, email: user.email },
          subject: `Change Request for Circular ${circularId}`,
          comment: {
            body: `${name} has requested an edit. Review at ${origin}/circulars`,
          },
        })
      }

      if (!zendeskTicketId) throw new Response(null, { status: 500 })

      await createChangeRequest(
        {
          circularId: parseFloat(circularId),
          ...props,
          submitter,
          zendeskTicketId,
          eventId,
        },
        user
      )
      newCircular = null
      break
    case 'edit':
      if (circularId === undefined)
        throw new Response('circularId is required', { status: 400 })

      await putVersion(
        {
          circularId: parseFloat(circularId),
          ...props,
        },
        user
      )
      newCircular = await get(parseFloat(circularId))
      break
    case 'new':
      newCircular = await put({ ...props, submittedHow: 'web' }, user)
      break
    default:
      break
  }
  return { newCircular, intent }
}

export default function () {
  const result = useActionData<typeof action>()
  const {
    items,
    page,
    totalPages,
    totalItems,
    queryFallback,
    requestedChangeCount,
    limit,
    isGroupView,
  } = useLoaderData<typeof loader>()

  // Concatenate items from the action and loader functions
  const allItems = [
    ...(result?.newCircular ? [result.newCircular] : []),
    ...(items || []),
  ]

  const formId = useId()
  const [searchParams] = useSearchParams()

  // Strip off the ?index param if we navigated here from a form.
  // See https://remix.run/docs/en/main/guides/index-query-param.
  searchParams.delete('index')

  const query = searchParams.get('query') || ''
  const startDate = searchParams.get('startDate') || undefined
  const endDate = searchParams.get('endDate') || undefined
  const eventTypesExclude = [
    ...new Set(
      searchParams.getAll('eventTypesExclude').filter(eventTypeIsValid)
    ),
  ]
  const eventTypes = [
    ...new Set(searchParams.getAll('eventTypes').filter(eventTypeIsValid)),
  ].filter((type) => !eventTypesExclude.includes(type))
  const eventTypesLogic =
    searchParams.get('eventTypesLogic') === 'AND' ? 'AND' : 'OR'
  const view = searchParams.get('view') || 'index'

  let searchString = searchParams.toString()
  if (searchString) searchString = `?${searchString}`

  const [inputQuery, setInputQuery] = useState(query)
  const clean = inputQuery === query

  return (
    <>
      <ArchiveHeader
        result={result}
        requestedChangeCount={requestedChangeCount}
        formId={formId}
        inputQuery={inputQuery}
        setInputQuery={setInputQuery}
        queryFallback={queryFallback}
      ></ArchiveHeader>

      {clean && (
        <>
          {isGroupView ? (
            <SynonymGroupIndex
              allItems={items as SynonymGroup[]}
              searchString={searchString}
              totalItems={totalItems}
              query={query}
            />
          ) : (
            <ArchiveIndex
              allItems={allItems as CircularMetadata[]}
              searchString={searchString}
              totalItems={totalItems}
              query={query}
            />
          )}

          <PaginationSelectionFooter
            query={query}
            startDate={startDate}
            endDate={endDate}
            eventTypes={eventTypes}
            eventTypesExclude={eventTypesExclude}
            eventTypesLogic={eventTypesLogic}
            page={page}
            limit={limit}
            totalPages={totalPages}
            form={formId}
            view={view}
          />
        </>
      )}
    </>
  )
}

export function ErrorBoundary() {
  const formId = useId()
  const error = useRouteError()
  console.error('Search error:', error)
  return (
    <ArchiveHeader formId={formId}>
      <div className="margin-top-4">
        <Alert type="error" headingLevel="h2" heading="Archive Unavailable">
          Browsing the Circulars Archive is currently unavailable. Please check
          back later.
          <br />
          Note: Circulars may still be able to be submitted through the web form
          or by email and should still be distributed to subscribers.
        </Alert>
      </div>
    </ArchiveHeader>
  )
}
