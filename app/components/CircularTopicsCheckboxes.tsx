/*!
 * Copyright © 2023 United States Government as represented by the
 * Administrator of the National Aeronautics and Space Administration.
 * All Rights Reserved.
 *
 * SPDX-License-Identifier: Apache-2.0
 */
import { useRef, useState } from 'react'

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
  const showEventTypes = Boolean(useFeature('EVENTTYPE'))
  const defaultAll = Boolean(defaultSelected?.includes('gcn.circulars'))
  const selectedRef = useRef(new Set<string>())
  const [selectedCount, setSelectedCount] = useState(0)

  const circularNodes = showEventTypes
    ? sortEventTypes(eventTypes).map((eventType) => {
        const topic = formatTopic(eventType)
        return {
          id: topic,
          name: topic,
          className: 'sub-option',
          defaultChecked: defaultSelected?.includes(topic) ?? false,
          label: (
            <>
              {eventTypesHumanReadable[eventType]?.singular ?? eventType}
              <small className="text-base padding-left-1">
                <code>{topic}</code>
              </small>
            </>
          ),
        }
      })
    : [
        {
          id: 'gcn.circulars',
          name: 'gcn.circulars',
          className: 'sub-option',
          defaultChecked: defaultAll,
          label: 'gcn.circulars',
        },
      ]

  const handleCheck = (childRef: HTMLInputElement) => {
    if (childRef.checked) selectedRef.current.add(childRef.id)
    else selectedRef.current.delete(childRef.id)
    const count = selectedRef.current.size
    if (count !== selectedCount) {
      setSelectedCount(count)
      validationFunction?.(count > 0)
    }
  }

  return (
    <>
      <NestedCheckboxes
        nodes={[
          {
            id: showEventTypes ? 'gcn.circulars' : 'Circulars',
            name: showEventTypes ? 'gcn.circulars' : '',
            defaultChecked: showEventTypes && defaultAll,
            link: showEventTypes ? '/docs/circulars/event-types' : '/circulars',
            label: showEventTypes ? (
              <>
                All Circulars{' '}
                <small className="text-base">
                  <code>gcn.circulars</code>
                </small>
              </>
            ) : (
              'Circulars'
            ),
            nodes: circularNodes,
          },
        ]}
        childOnCheckHandler={handleCheck}
      />
      <div className="text-bold text-ink">
        {selectedCount === 0
          ? 'No Circulars selected'
          : selectedCount === circularNodes.length
            ? 'All Circulars selected'
            : `${selectedCount} circular ${selectedCount === 1 ? 'sub-topic' : 'sub-topics'} selected`}
      </div>
    </>
  )
}
