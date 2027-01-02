/*!
 * Copyright © 2023 United States Government as represented by the
 * Administrator of the National Aeronautics and Space Administration.
 * All Rights Reserved.
 *
 * SPDX-License-Identifier: Apache-2.0
 */
import { Form, Link, useSearchParams, useSubmit } from '@remix-run/react'
import {
  Alert,
  Button,
  ButtonGroup,
  ErrorMessage,
  Icon,
  Label,
  TextInput,
} from '@trussworks/react-uswds'
import { useState } from 'react'

import { DateSelector } from './DateSelectorMenu'
import { EventTypeBreadcrumb } from './EventTypeBreadcrumb'
import { EventTypeSelectorMenu } from './EventTypeSelectorMenu'
import { LuceneAccordion } from './LuceneMenu'
import { SortSelector } from './SortSelectorButton'
import Hint from '~/components/Hint'
import { ToolbarButtonGroup } from '~/components/ToolbarButtonGroup'
import { useFeature, usePermissionModerator } from '~/root'
import {
  eventTypeIsValid,
  eventTypesHumanReadable,
} from '~/routes/circulars/circulars.lib'

import searchImg from 'nasawds/src/img/usa-icons-bg/search--white.svg'

const ArchiveHeaderText = ({
  eventTypeLabel,
}: {
  eventTypeLabel?: string
} = {}) => (
  <>
    <h1>GCN Circulars{eventTypeLabel ? `: ${eventTypeLabel}` : ''}</h1>
    <p className="usa-paragraph">
      GCN Circulars are rapid bulletins submitted by and distributed to the
      community. See the{' '}
      <Link className="usa-link" to="/docs/circulars">
        documentation
      </Link>{' '}
      for help with subscribing to or submitting Circulars.
    </p>
  </>
)

type ArchiveHeaderProps = {
  result?: any
  children?: React.ReactNode
  requestedChangeCount?: number
  formId: string
  inputQuery?: string
  setInputQuery?: (query: string) => void
  queryFallback?: boolean
  eventType?: string
}
export default function ArchiveHeader({
  result,
  children,
  requestedChangeCount = 0,
  formId,
  inputQuery = '',
  setInputQuery = () => {},
  queryFallback,
  eventType,
}: ArchiveHeaderProps) {
  const submit = useSubmit()
  const [searchParams] = useSearchParams()
  const userIsModerator = usePermissionModerator()
  const showEventTypes = useFeature('EVENTTYPE')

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
  const sort = searchParams.get('sort') || 'circularID'
  const [view, setView] = useState(searchParams.get('view') || 'index')
  const isGroupView = view === 'group'

  const eventTypeHumanReadable = eventType
    ? eventTypesHumanReadable[eventType]?.plural
    : undefined
  const eventTypeLabel = eventTypeHumanReadable || undefined

  let searchString = searchParams.toString()
  if (searchString) searchString = `?${searchString}`

  const searchText = isGroupView ? 'Event Name' : 'Search'

  function getSelection(selectionOption: string) {
    return selectionOption === view
      ? 'usa-button padding-y-1'
      : 'usa-button usa-button--outline padding-y-1'
  }

  return (
    <>
      <EventTypeBreadcrumb eventType={eventType} />
      {result?.intent === 'delete' && result?.newCircular && (
        <Alert
          type="success"
          headingLevel="h1"
          slim
          heading="Circular Submitted"
        >
          Circular {result.newCircular.circularId} with subject “
          {result.newCircular.subject}” has been permanently deleted.
        </Alert>
      )}
      {result?.intent === 'new' && result?.newCircular && (
        <Alert
          type="success"
          headingLevel="h1"
          slim
          heading="Circular Submitted"
        >
          Your circular has been successfully submitted as{' '}
          <Link
            className="usa-link"
            to={`/circulars/${result.newCircular.circularId}`}
          >
            GCN Circular {result.newCircular.circularId}
          </Link>
          .
        </Alert>
      )}
      {result?.intent === 'edit' && result?.newCircular && (
        <Alert type="success" headingLevel="h1" slim heading="Circular Edited">
          Your edit has been successfully saved as a new version of{' '}
          <Link
            className="usa-link"
            to={`/circulars/${result.newCircular.circularId}`}
          >
            GCN Circular {result.newCircular.circularId}
          </Link>
          .
        </Alert>
      )}
      {result?.intent === 'correction' && (
        <Alert
          type="success"
          headingLevel="h1"
          slim
          heading="Request Submitted"
        >
          Thank you for your correction. A GCN Circulars moderator will review
          it shortly.
        </Alert>
      )}

      <ArchiveHeaderText eventTypeLabel={eventTypeLabel} />

      {userIsModerator && requestedChangeCount > 0 && (
        <Link to="moderation" className="usa-button usa-button--outline">
          Review {requestedChangeCount} Requested Change
          {requestedChangeCount > 1 ? 's' : ''}
        </Link>
      )}
      {userIsModerator && (
        <Link to="/synonyms" className="usa-button usa-button--outline">
          Synonym Moderation
        </Link>
      )}

      <ToolbarButtonGroup className="position-sticky top-0 bg-white margin-bottom-1 padding-top-1 z-300">
        <Form
          preventScrollReset
          className="display-inline-block usa-search usa-search--small"
          role="search"
          id={formId}
        >
          <Label srOnly htmlFor="query">
            Search
          </Label>
          <input type="hidden" name="view" value={view} />
          <TextInput
            autoFocus
            className="minw-15"
            id="query"
            name="query"
            type="search"
            defaultValue={inputQuery}
            placeholder={searchText}
            aria-describedby="searchHint"
            onChange={({ target: { form, value } }) => {
              setInputQuery(value)
              if (!value) submit(form, { preventScrollReset: true })
            }}
          />
          <Button type="submit">
            <img
              src={searchImg}
              className="usa-search__submit-icon"
              alt="Search"
            />
          </Button>
        </Form>

        {!eventType && (
          <ButtonGroup type="segmented">
            <Button
              type="submit"
              form={formId}
              onClick={() => {
                setView('index')
              }}
              className={getSelection('index')}
            >
              <Icon.List role="presentation" />
              Circulars
            </Button>
            <Button
              type="submit"
              form={formId}
              onClick={() => setView('group')}
              className={getSelection('group')}
            >
              <Icon.ContentCopy role="presentation" />
              Events
            </Button>
          </ButtonGroup>
        )}

        <Link to={`/circulars/new${searchString}`}>
          <Button type="button" className="padding-y-1">
            <Icon.Edit role="presentation" /> New
          </Button>
        </Link>
        {!isGroupView && (
          <DateSelector
            form={formId}
            defaultStartDate={startDate}
            defaultEndDate={endDate}
          />
        )}
        {showEventTypes && !isGroupView && !eventType && (
          <EventTypeSelectorMenu
            form={formId}
            defaultEventTypes={eventTypes}
            defaultEventTypesLogic={eventTypesLogic}
            defaultEventTypesExclude={eventTypesExclude}
          />
        )}

        {query && !isGroupView && (
          <SortSelector form={formId} defaultValue={sort} />
        )}
      </ToolbarButtonGroup>
      {queryFallback && (
        <ErrorMessage>
          "{query}" does not adhere to advanced search syntax. Please refer to
          the{' '}
          <Link
            className="usa-link"
            to="/docs/circulars/archive#advanced-search"
          >
            documentation
          </Link>{' '}
          and try again.
        </ErrorMessage>
      )}
      <Hint id="searchHint">
        {isGroupView ? (
          <>
            Search for Event Groups by event name (e.g. 'GRB 123456A',
            'GRB123456A', '123456A'). <br />
          </>
        ) : (
          <>
            Search for Circulars by submitter, subject, or body text (e.g.
            'Fermi GRB'). <br />
            To navigate to a specific circular, enter the associated Circular ID
            (e.g. 'gcn123', 'Circular 123', or '123').
          </>
        )}
      </Hint>

      {!isGroupView && <LuceneAccordion />}
      {children}
    </>
  )
}
