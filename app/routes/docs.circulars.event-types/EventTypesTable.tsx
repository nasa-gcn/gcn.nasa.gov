/*!
 * Copyright © 2023 United States Government as represented by the
 * Administrator of the National Aeronautics and Space Administration.
 * All Rights Reserved.
 *
 * SPDX-License-Identifier: Apache-2.0
 */
import { Link } from '@remix-run/react'
import { Table } from '@trussworks/react-uswds'

import {
  type EventType,
  eventTypeMatchers,
  eventTypes,
  eventTypesHumanReadable,
  formatEventTypeSlug,
} from '~/routes/circulars/circulars.lib'

const trailingEventTypeOrder: Partial<Record<EventType, number>> = {
  Misc: 1,
  Retraction: 2,
}

function sortEventTypes(types: readonly EventType[] = eventTypes): EventType[] {
  return [...types].sort((a, b) => {
    const aOrder = trailingEventTypeOrder[a] ?? 0
    const bOrder = trailingEventTypeOrder[b] ?? 0
    if (aOrder !== bOrder) return aOrder - bOrder
    const aLabel = eventTypesHumanReadable[a]?.singular ?? a
    const bLabel = eventTypesHumanReadable[b]?.singular ?? b
    return aLabel.localeCompare(bLabel, 'en')
  })
}

export const eventTypeDescriptions: Record<EventType, string> = {
  Afterglow:
    'Multi-wavelength emission following a high-energy transient such as a gamma-ray burst.',
  FRB: 'Millisecond-duration radio pulses detected by facilities like CHIME and DSA-110.',
  GRB: 'Prompt gamma-ray burst detections, localizations, and follow-up reports, including X-ray flashes (XRFs).',
  'Gamma-ray Transient':
    'High-energy gamma-ray triggers and observations from missions including Fermi, Swift-BAT, INTEGRAL, Konus, SVOM, and HAWC.',
  GW: 'Gravitational-wave alerts, candidate events, and follow-up reports from observatories such as LIGO, Virgo, and KAGRA.',
  Kilonova:
    'Fast transients powered by r-process nucleosynthesis, often associated with compact binary mergers.',
  SGR: 'Soft gamma repeaters and magnetar bursts or outbursts.',
  Neutrino:
    'High-energy and astrophysical neutrino alerts and follow-up observations from detectors like IceCube, ANTARES, KM3NeT, Super-Kamiokande, and SNEWS.',
  Nova: 'Classical and recurrent novae (distinct from supernovae).',
  'Optical Transient':
    'Optical photometry, counterpart discoveries, and follow-up observations from optical surveys and telescopes (e.g., ZTF, Pan-STARRS, Rubin, Swift-UVOT, Keck, Gemini).',
  'Radio Transient':
    'Radio-band detections, monitoring, and upper limits from radio arrays (e.g., VLA, MeerKAT, ATCA, ALMA, LOFAR, ASKAP).',
  SN: 'Supernova discoveries, classifications, and follow-up observations.',
  'X-ray Transient':
    'X-ray triggers, detections, and follow-up observations from missions like Einstein Probe, Swift-XRT, MAXI, Chandra, XMM-Newton, NICER, and NuSTAR.',
  Misc: "Default category assigned automatically when a Circular's subject line does not match any other event type.",
  Retraction:
    'Retractions, false triggers, duplicates, or notices indicating that a prior alert is not astrophysical.',
}

function formatEventTypeKafkaTopic(eventType: EventType): string {
  return `gcn.circulars.${eventType.toLowerCase().replaceAll(' ', '_')}`
}

const orderedEventTypes = sortEventTypes()

export function EventTypesTable() {
  return (
    <Table bordered stackedStyle="headers">
      <thead>
        <tr>
          <th scope="col">Event Type</th>
          <th scope="col">Identifier</th>
          <th scope="col">Description</th>
          <th scope="col">Kafka Topic</th>
        </tr>
      </thead>
      <tbody>
        {orderedEventTypes.map((type) => {
          const label = eventTypesHumanReadable[type]?.singular ?? type
          return (
            <tr key={type}>
              <th scope="row" data-label="Event Type">
                <Link
                  className="usa-link"
                  to={`/circulars/types/${formatEventTypeSlug(type)}`}
                >
                  {label}
                </Link>
              </th>
              <td data-label="Identifier">
                <code>{type}</code>
              </td>
              <td data-label="Description">{eventTypeDescriptions[type]}</td>
              <td data-label="Kafka Topic">
                <code>{formatEventTypeKafkaTopic(type)}</code>
              </td>
            </tr>
          )
        })}
      </tbody>
    </Table>
  )
}

export function EventTypeMatchers() {
  return (
    <details className="margin-y-2">
      <summary className="text-bold">
        View regular expression matching rules
      </summary>
      <Table bordered stackedStyle="headers">
        <thead>
          <tr>
            <th scope="col">Event Type</th>
            <th scope="col">Subject Patterns</th>
          </tr>
        </thead>
        <tbody>
          {orderedEventTypes.map((type) => {
            const label = eventTypesHumanReadable[type]?.singular ?? type
            const matchers = eventTypeMatchers[type]
            return (
              <tr key={type}>
                <th scope="row" data-label="Event Type">
                  {label}
                  {label !== type && ` (${type})`}
                </th>
                <td data-label="Subject Patterns">
                  {matchers.length > 0 ? (
                    matchers.map((pattern, index) => (
                      <span key={pattern.source}>
                        {index > 0 && ', '}
                        <code>{pattern.toString()}</code>
                      </span>
                    ))
                  ) : (
                    <em>
                      Assigned automatically when no other event type pattern
                      matches.
                    </em>
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </Table>
    </details>
  )
}
