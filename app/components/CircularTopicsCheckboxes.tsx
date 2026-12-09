/*!
 * Copyright © 2023 United States Government as represented by the
 * Administrator of the National Aeronautics and Space Administration.
 * All Rights Reserved.
 *
 * SPDX-License-Identifier: Apache-2.0
 */
import { Link } from '@remix-run/react'
import { Checkbox } from '@trussworks/react-uswds'
import { useEffect, useRef, useState } from 'react'

import { useFeature } from '~/root'
import {
  eventTypes,
  eventTypesHumanReadable,
  sortEventTypes,
} from '~/routes/circulars/circulars.lib'

import styles from './nested-checkboxes/nested-checkboxes.module.css'

const formatTopic = (eventType: string) =>
  `gcn.circulars.${eventType.toLowerCase().replaceAll(' ', '_')}`

export function CircularTopicsCheckboxes({
  defaultSelected,
  validationFunction,
}: {
  defaultSelected?: string[]
  validationFunction?: (valid: boolean) => void
}) {
  const showEventTypes = useFeature('EVENTTYPE')
  const [allCirculars, setAllCirculars] = useState(
    Boolean(defaultSelected?.includes('gcn.circulars'))
  )
  const defaultSubtopics =
    defaultSelected?.filter((topic) => topic.startsWith('gcn.circulars.')) ?? []
  const [selectedSubtopics, setSelectedSubtopics] = useState(
    () => new Set<string>(defaultSubtopics)
  )
  const [expanded, setExpanded] = useState(
    defaultSubtopics.length > 0 && !allCirculars
  )
  const topLevelRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (topLevelRef.current) {
      topLevelRef.current.indeterminate =
        !allCirculars && selectedSubtopics.size > 0
    }
  }, [allCirculars, selectedSubtopics])

  useEffect(() => {
    validationFunction?.(
      allCirculars || (Boolean(showEventTypes) && selectedSubtopics.size > 0)
    )
  }, [allCirculars, showEventTypes, selectedSubtopics, validationFunction])

  const allCircularsCheckbox = (
    <Checkbox
      id="gcn.circulars"
      name="gcn.circulars"
      inputRef={topLevelRef}
      checked={allCirculars}
      onChange={(e) => {
        setAllCirculars(e.target.checked)
        setSelectedSubtopics(new Set())
      }}
      className="display-inline-block"
      label={
        <>
          <span className="padding-right-1">
            All Circulars{' '}
            <small className="text-base">
              <code>gcn.circulars</code>
            </small>
          </span>
          <Link
            className="usa-link"
            to={showEventTypes ? '/docs/circulars/event-types' : '/circulars'}
            target="_blank"
            onClick={(e) => e.stopPropagation()}
          >
            Details
          </Link>
        </>
      }
    />
  )

  return (
    <>
      {showEventTypes ? (
        <ul role="tree" aria-multiselectable>
          <li
            role="treeitem"
            aria-expanded={expanded}
            aria-selected={false}
            onClick={() => setExpanded((prev) => !prev)}
            className={styles.node}
          >
            <span onClick={(e) => e.stopPropagation()}>
              {allCircularsCheckbox}
            </span>
            <ul
              hidden={!expanded}
              className={styles.leaf}
              onClick={(e) => e.stopPropagation()}
            >
              {sortEventTypes(eventTypes).map((eventType) => {
                const topic = formatTopic(eventType)
                return (
                  <li role="treeitem" key={topic} aria-selected={false}>
                    <Checkbox
                      id={topic}
                      name={topic}
                      className="sub-option"
                      disabled={allCirculars}
                      checked={allCirculars || selectedSubtopics.has(topic)}
                      onChange={(e) => {
                        const next = new Set(selectedSubtopics)
                        if (e.target.checked) next.add(topic)
                        else next.delete(topic)
                        setSelectedSubtopics(next)
                      }}
                      label={
                        <>
                          {eventTypesHumanReadable[eventType]?.singular ??
                            eventType}
                          <div className="padding-left-1 display-inline">
                            <small className="text-base">
                              <code>{topic}</code>
                            </small>
                          </div>
                        </>
                      }
                    />
                  </li>
                )
              })}
            </ul>
          </li>
        </ul>
      ) : (
        allCircularsCheckbox
      )}
      <div className="text-bold text-ink">
        {allCirculars
          ? 'All Circulars selected'
          : showEventTypes
            ? `${selectedSubtopics.size} circular ${selectedSubtopics.size === 1 ? 'sub-topic' : 'sub-topics'} selected`
            : '0 circular topics selected'}
      </div>
    </>
  )
}
