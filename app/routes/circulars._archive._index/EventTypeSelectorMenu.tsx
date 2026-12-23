/*!
 * Copyright © 2023 United States Government as represented by the
 * Administrator of the National Aeronautics and Space Administration.
 * All Rights Reserved.
 *
 * SPDX-License-Identifier: Apache-2.0
 */
import { Link, useSubmit } from '@remix-run/react'
import {
  Button,
  ButtonGroup,
  CardBody,
  CardFooter,
  CardHeader,
  Checkbox,
  Grid,
  Icon,
  Tag,
} from '@trussworks/react-uswds'
import classNames from 'classnames'
import { useEffect, useRef, useState } from 'react'
import { useOnClickOutside } from 'usehooks-ts'

import DetailsDropdownContent from '~/components/DetailsDropdownContent'
import {
  type EventType,
  eventTypeIsValid,
  eventTypes,
  eventTypesHumanReadable,
  formatEventTypeSlug,
  sortEventTypes,
} from '~/routes/circulars/circulars.lib'

import styles from './EventTypeSelectorMenu.module.css'

type EventTypeState = 'neutral' | 'include' | 'exclude'

const sortedEventTypes = sortEventTypes(eventTypes)

function EventTypeSelectorButton({
  includeCount,
  excludeCount,
  expanded,
  className,
  ...props
}: {
  includeCount: number
  excludeCount: number
  expanded?: boolean
} & Omit<Parameters<typeof Button>[0], 'children' | 'type'>) {
  const hasFilters = includeCount > 0 || excludeCount > 0
  let badgeText = ''
  if (includeCount > 0 && excludeCount > 0) {
    badgeText = `+${includeCount}, −${excludeCount}`
  } else if (includeCount > 0) {
    badgeText = `${includeCount}`
  } else if (excludeCount > 0) {
    badgeText = `−${excludeCount}`
  }

  return (
    <Button
      type="button"
      className={classNames(className, 'padding-y-1 padding-x-2')}
      aria-expanded={expanded}
      aria-label={
        hasFilters
          ? `Filter by event type (${badgeText} active)`
          : 'Filter by event type'
      }
      {...props}
    >
      <Icon.FilterList role="presentation" />
      {hasFilters ? `Event types (${badgeText})` : 'Filter by event type'}
      {expanded ? (
        <Icon.ExpandLess role="presentation" />
      ) : (
        <Icon.ExpandMore role="presentation" />
      )}
    </Button>
  )
}

function TriStateRow({
  eventType,
  state,
  onCycle,
  onNavigate,
}: {
  eventType: EventType
  state: EventTypeState
  onCycle: () => void
  onNavigate: () => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const slug = formatEventTypeSlug(eventType)
  const humanReadable =
    eventTypesHumanReadable[eventType]?.singular ?? eventType
  const pluralName = eventTypesHumanReadable[eventType]?.plural ?? eventType

  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.indeterminate = state === 'exclude'
    }
  }, [state])

  return (
    <Grid
      row
      gap={1}
      className={classNames(
        'flex-align-center flex-no-wrap padding-x-1 padding-y-05 radius-md hover:bg-base-lightest',
        styles.row
      )}
    >
      <Grid col="fill" className="minw-0">
        <Checkbox
          form=""
          id={`event-type-check-${slug}`}
          name={`event-type-check-${slug}`}
          className="margin-0 bg-transparent"
          checked={state === 'include'}
          aria-checked={state === 'exclude' ? 'mixed' : state === 'include'}
          inputRef={inputRef}
          onChange={onCycle}
          label={
            <>
              {humanReadable}
              {eventType !== humanReadable && (
                <span className="text-base"> ({eventType})</span>
              )}
            </>
          }
        />
      </Grid>
      {state !== 'neutral' && (
        <Grid col="auto">
          <label
            htmlFor={`event-type-check-${slug}`}
            className="cursor-pointer display-inline-flex"
          >
            {state === 'include' ? (
              <Tag className="bg-success-dark text-white font-sans-3xs display-inline-flex flex-align-center">
                <Icon.Check className="margin-right-05" role="presentation" />
                Include
              </Tag>
            ) : (
              <Tag className="bg-error text-white font-sans-3xs display-inline-flex flex-align-center">
                <Icon.Close className="margin-right-05" role="presentation" />
                Exclude
              </Tag>
            )}
          </label>
        </Grid>
      )}
      <Grid col="auto">
        <Link
          to={`/circulars/types/${slug}`}
          className="display-inline-flex flex-align-center flex-justify-center padding-x-1 border-left border-base-lighter text-base-darker radius-right-md hover:text-primary hover:bg-primary-lighter"
          title={`View ${pluralName} page`}
          aria-label={`View ${pluralName} page`}
          onClick={onNavigate}
        >
          <Icon.Launch role="presentation" />
        </Link>
      </Grid>
    </Grid>
  )
}

export function EventTypeSelectorMenu({
  form,
  defaultEventTypes = [],
  defaultEventTypesLogic = 'OR',
  defaultEventTypesExclude = [],
}: {
  form?: string
  defaultEventTypes?: string[]
  defaultEventTypesLogic?: 'AND' | 'OR'
  defaultEventTypesExclude?: string[]
}) {
  const ref = useRef<HTMLDivElement>(null)
  const formAnchorRef = useRef<HTMLInputElement>(null)
  const [showContent, setShowContent] = useState(false)
  const submit = useSubmit()

  const [pendingInclude, setPendingInclude] = useState<EventType[]>(() =>
    defaultEventTypes.filter(eventTypeIsValid)
  )
  const [pendingExclude, setPendingExclude] = useState<EventType[]>(() =>
    defaultEventTypesExclude.filter(eventTypeIsValid)
  )
  const [pendingLogic, setPendingLogic] = useState<'AND' | 'OR'>(
    defaultEventTypesLogic
  )

  function openDropdown() {
    setPendingInclude(defaultEventTypes.filter(eventTypeIsValid))
    setPendingExclude(defaultEventTypesExclude.filter(eventTypeIsValid))
    setPendingLogic(defaultEventTypesLogic)
    setShowContent(true)
  }

  function closeDropdown() {
    setShowContent(false)
  }

  useOnClickOutside(ref, closeDropdown)

  function cycleEventType(eventType: EventType) {
    if (pendingInclude.includes(eventType)) {
      setPendingInclude((curr) => curr.filter((type) => type !== eventType))
      setPendingExclude((curr) => [...curr, eventType])
    } else if (pendingExclude.includes(eventType)) {
      setPendingExclude((curr) => curr.filter((type) => type !== eventType))
    } else {
      setPendingInclude((curr) => [...curr, eventType])
    }
  }

  function handleSelectAll() {
    setPendingInclude([...sortedEventTypes])
    setPendingExclude([])
  }

  function handleResetAll() {
    setPendingInclude([])
    setPendingExclude([])
    setPendingLogic('OR')
  }

  function handleApply() {
    closeDropdown()
    const formElement = formAnchorRef.current?.form
    if (!formElement) return

    const formData = new FormData(formElement)
    formData.delete('eventTypes')
    formData.delete('eventTypesExclude')
    formData.delete('eventTypesLogic')

    for (const type of sortedEventTypes) {
      if (pendingInclude.includes(type)) {
        formData.append('eventTypes', type)
      } else if (pendingExclude.includes(type)) {
        formData.append('eventTypesExclude', type)
      }
    }

    if (pendingInclude.length > 1) {
      formData.set('eventTypesLogic', pendingLogic)
    }

    submit(formData)
  }

  const includeCount = defaultEventTypes.length
  const excludeCount = defaultEventTypesExclude.length

  return (
    <div
      ref={ref}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && showContent) {
          closeDropdown()
          ref.current?.querySelector('button')?.focus()
        }
      }}
    >
      <input type="hidden" disabled form={form} ref={formAnchorRef} />
      {defaultEventTypes.map((type) => (
        <input
          key={`inc-${type}`}
          type="hidden"
          name="eventTypes"
          value={type}
          form={form}
        />
      ))}
      {defaultEventTypesExclude.map((type) => (
        <input
          key={`exc-${type}`}
          type="hidden"
          name="eventTypesExclude"
          value={type}
          form={form}
        />
      ))}
      {includeCount > 1 && (
        <input
          type="hidden"
          name="eventTypesLogic"
          value={defaultEventTypesLogic}
          form={form}
        />
      )}

      <EventTypeSelectorButton
        includeCount={includeCount}
        excludeCount={excludeCount}
        expanded={showContent}
        onClick={() => {
          if (showContent) closeDropdown()
          else openDropdown()
        }}
      />

      <DetailsDropdownContent
        className={classNames('width-mobile', styles.dropdown, {
          'display-none': !showContent,
        })}
      >
        <CardHeader className="padding-bottom-0">
          <Grid row gap={1} className="flex-align-center flex-justify">
            <Grid
              col="auto"
              className="display-flex flex-align-center text-no-wrap"
            >
              <span className="text-bold">Filter by event type</span>
              <Link
                to="/docs/circulars/archive"
                className="usa-link margin-left-05 text-base display-flex flex-align-center"
                title="Learn more about circulars archive documentation"
                aria-label="Circulars archive documentation"
              >
                <Icon.Help role="presentation" />
              </Link>
            </Grid>

            <Grid col="auto">
              <ButtonGroup type="segmented" className="margin-0">
                <Button
                  type="button"
                  outline={pendingLogic !== 'OR'}
                  onClick={() => setPendingLogic('OR')}
                  className="padding-y-05 padding-x-1"
                  title="Match ANY included event type"
                >
                  Any (OR)
                </Button>
                <Button
                  type="button"
                  outline={pendingLogic !== 'AND'}
                  onClick={() => setPendingLogic('AND')}
                  className="padding-y-05 padding-x-1"
                  title="Match ALL included event types"
                >
                  All (AND)
                </Button>
              </ButtonGroup>
            </Grid>
          </Grid>
        </CardHeader>

        <CardBody>
          <div className="display-flex flex-align-center margin-bottom-1">
            <Button
              type="button"
              unstyled
              onClick={handleSelectAll}
              className="width-auto"
            >
              Select all ({sortedEventTypes.length})
            </Button>
            <span className="text-base margin-x-1" aria-hidden="true">
              |
            </span>
            <Button
              type="button"
              unstyled
              onClick={handleResetAll}
              className="width-auto"
            >
              Reset
            </Button>
          </div>

          <div
            className={classNames(
              'maxh-card-lg overflow-y-auto padding-right-05',
              styles.list
            )}
          >
            {sortedEventTypes.map((eventType) => {
              const state: EventTypeState = pendingExclude.includes(eventType)
                ? 'exclude'
                : pendingInclude.includes(eventType)
                  ? 'include'
                  : 'neutral'
              return (
                <TriStateRow
                  key={eventType}
                  eventType={eventType}
                  state={state}
                  onCycle={() => cycleEventType(eventType)}
                  onNavigate={closeDropdown}
                />
              )
            })}
          </div>
        </CardBody>

        <CardFooter>
          <Grid row gap={1} className="flex-align-center flex-justify">
            <Grid col="auto">
              <span className="font-sans-xs text-base-dark">
                {pendingInclude.length > 0 || pendingExclude.length > 0 ? (
                  <>
                    <strong>{pendingInclude.length}</strong> included,{' '}
                    <strong>{pendingExclude.length}</strong> excluded
                  </>
                ) : (
                  'All circulars shown'
                )}
              </span>
            </Grid>
            <Grid col="auto">
              <ButtonGroup className="margin-0 flex-row flex-no-wrap">
                <Button
                  type="button"
                  outline
                  className="padding-y-1 padding-x-2 width-auto"
                  onClick={closeDropdown}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  className="padding-y-1 padding-x-2 width-auto"
                  onClick={handleApply}
                >
                  Apply
                </Button>
              </ButtonGroup>
            </Grid>
          </Grid>
        </CardFooter>
      </DetailsDropdownContent>
    </div>
  )
}
