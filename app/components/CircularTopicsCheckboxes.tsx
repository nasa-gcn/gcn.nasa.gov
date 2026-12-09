/*!
 * Copyright © 2023 United States Government as represented by the
 * Administrator of the National Aeronautics and Space Administration.
 * All Rights Reserved.
 *
 * SPDX-License-Identifier: Apache-2.0
 */
import { Checkbox } from '@trussworks/react-uswds'
import { useEffect, useRef, useState } from 'react'

import { NestedCheckboxes } from './nested-checkboxes/NestedCheckboxes'
import { useFeature } from '~/root'
import {
  eventTypes,
  eventTypesHumanReadable,
  sortEventTypes,
} from '~/routes/circulars/circulars.lib'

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
  const selectedRef = useRef(new Set<string>())
  const [subtopicCount, setSubtopicCount] = useState(0)

  useEffect(() => {
    validationFunction?.(
      allCirculars || (Boolean(showEventTypes) && subtopicCount > 0)
    )
  }, [allCirculars, showEventTypes, subtopicCount, validationFunction])

  const handleChildCheck = (childRef: HTMLInputElement) => {
    if (childRef.checked) selectedRef.current.add(childRef.name)
    else selectedRef.current.delete(childRef.name)
    if (selectedRef.current.size !== subtopicCount) {
      setSubtopicCount(selectedRef.current.size)
    }
  }

  return (
    <>
      <Checkbox
        id="gcn.circulars"
        name="gcn.circulars"
        checked={allCirculars}
        onChange={(e) => setAllCirculars(e.target.checked)}
        label={
          <>
            All Circulars{' '}
            <small className="text-base">
              <code>gcn.circulars</code>
            </small>
          </>
        }
      />
      {showEventTypes && (
        <NestedCheckboxes
          nodes={[
            {
              id: 'Circulars by Event Type',
              label: 'Circulars by Event Type',
              name: '',
              link: '/docs/circulars/event-types',
              disabled: allCirculars,
              nodes: sortEventTypes(eventTypes).map((eventType) => {
                const topic = formatTopic(eventType)
                return {
                  id: topic,
                  name: topic,
                  className: 'sub-option',
                  disabled: allCirculars,
                  defaultChecked: defaultSelected?.includes(topic) ?? false,
                  label: (
                    <>
                      {eventTypesHumanReadable[eventType]?.singular ??
                        eventType}{' '}
                      <small className="text-base">
                        <code>{topic}</code>
                      </small>
                    </>
                  ),
                }
              }),
            },
          ]}
          childOnCheckHandler={handleChildCheck}
        />
      )}
      <div className="text-bold text-ink">
        {allCirculars
          ? 'All Circulars selected'
          : showEventTypes
            ? `${subtopicCount} circular ${subtopicCount === 1 ? 'sub-topic' : 'sub-topics'} selected`
            : '0 circular topics selected'}
      </div>
    </>
  )
}
