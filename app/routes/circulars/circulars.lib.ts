/*!
 * Copyright © 2023 United States Government as represented by the
 * Administrator of the National Aeronautics and Space Administration.
 * All Rights Reserved.
 *
 * SPDX-License-Identifier: Apache-2.0
 */
import { slug } from 'github-slugger'
import { dedent } from 'ts-dedent'

export interface CircularMetadata {
  circularId: number
  subject: string
  eventId?: string
  eventType?: string[]
}

export type SubmittedHow = 'web' | 'email' | 'email-legacy' | 'api'

export const circularFormats = ['text/plain', 'text/markdown'] as const
export type CircularFormat = (typeof circularFormats)[number]

export interface Circular extends CircularMetadata {
  sub?: string
  createdOn: number
  body: string
  submitter: string
  submittedHow?: SubmittedHow
  bibcode?: string
  editedBy?: string
  version?: number // 1: Original
  editedOn?: number
  format?: CircularFormat
}

export interface CircularChangeRequest extends CircularMetadata {
  body: string
  requestor: string
  requestorSub: string
  requestorEmail: string
  format: CircularFormat
  submitter: string
  createdOn: number
  zendeskTicketId: number
}

export interface CircularChangeRequestKeys {
  circularId: number
  requestorSub: string
}

export function getModifiedFields(
  circular: Circular,
  changeRequest: CircularChangeRequest
) {
  const excludedFields = [
    'circularId',
    'sub',
    'submittedHow',
    'format',
    'bibcode',
    'editedOn',
    'createdOn',
    'version',
  ]

  return (Object.keys(circular) as (keyof Circular)[])
    .filter((key) => {
      const changedValue = changeRequest[key as keyof CircularChangeRequest]
      const originalValue = circular[key]
      const valuesAreEqual =
        Array.isArray(changedValue) && Array.isArray(originalValue)
          ? changedValue.length === originalValue.length &&
            changedValue.every((value, index) => value === originalValue[index])
          : changedValue === originalValue

      return !valuesAreEqual && !excludedFields.includes(String(key))
    })
    .map((key) => String(key))
}

type SubjectMatcher = [RegExp, (match: RegExpMatchArray) => string]

const subjectMatchers: SubjectMatcher[] = [
  [
    /GRB[.\s_-]*(\d{6}(?:[a-z]|\.[0-9]+)?)/i,
    ([, id]) => `GRB ${id.toUpperCase()}`,
  ],
  [/SGR[.\s_-]*(J*\d{4}\.?\d*\+\d{4})/i, ([, id]) => `SGR ${id.toUpperCase()}`],
  [
    /SGR[.\s_-]*Swift[.\s_-]*(J*\d{4}\.?\d*\+\d{4})/i,
    ([, id]) => `SGR Swift ${id.toUpperCase()}`,
  ],
  [/IceCube[.\s_-]*(\d{6}[a-z])/i, ([, id]) => `IceCube-${id.toUpperCase()}`],
  [
    /IceCube[.\s_-]*Cascade[.\s_-]*(\d{6}[a-z])/i,
    ([, id]) => `IceCube-Cascade ${id.toUpperCase()}`,
  ],
  [/ZTF[.\s_-]*(\d{2}[a-z]*)/i, ([, id]) => `ZTF${id.toLowerCase()}`],
  [/HAWC[.\s_-]*(\d{6}A)/i, ([, id]) => `HAWC-${id.toUpperCase()}`],
  [
    /((?:LIGO|Virgo|KAGRA)(?:[/-](?:LIGO|Virgo|KAGRA))*)[-_ \s]?(S|G|GW)(\d{5,}[a-z]*)/i,
    ([, instrument, flag, id]) => {
      const normalizedInstrument = instrument
        .toUpperCase()
        .replace('VIRGO', 'Virgo')
      return `${normalizedInstrument} ${flag.toUpperCase()}${id.toLowerCase()}`
    },
  ],
  [/ANTARES[.\s_-]*(\d{6}[a-z])/i, ([, id]) => `ANTARES ${id}`.toUpperCase()],
  [
    /Baksan\sNeutrino\sObservatory\sAlert[.\s_-]*(\d{6}.\d{2})/i,
    ([, id]) => `Baksan Neutrino Observatory Alert ${id}`,
  ],
  [/EP[.\s_-]*(\d{6}[a-z])/i, ([, id]) => `EP${id.toLowerCase()}`],
  [
    /SN[.\s_-]*(\d{4}[a-z]*)/i,
    ([, id]) => `SN ${id.length == 5 ? id.toUpperCase() : id.toLowerCase()}`,
  ],
  [/GW[.\s_-]*(\d{6})/i, ([, id]) => `GW${id}`],
  [
    /FRB[.\s_-]*(\d{8}[a-z]|\d{6}[a-z]?)/i,
    ([, id]) => `FRB ${id}`.toUpperCase(),
  ],
  [/sb[.\s_-]*(\d{8})/i, ([, id]) => `sb${id}`],
  [/XRF[.\s_-]*(\d{6}[a-z]?)/i, ([, id]) => `XRF ${id.toUpperCase()}`],
  [/AT[.\s_-]*(\d{4}[a-z]+)/i, ([, id]) => `AT${id.toLowerCase()}`],
]

/** Format a Circular as plain text. */
export function formatCircularText({
  circularId,
  subject,
  createdOn,
  body,
  submitter,
}: Circular) {
  const d = new Date(createdOn)
  const [YY, MM, DD, hh, mm, ss] = [
    d.getUTCFullYear() % 100,
    d.getUTCMonth() + 1,
    d.getUTCDate(),
    d.getUTCHours(),
    d.getUTCMinutes(),
    d.getUTCSeconds(),
  ].map((i) => i.toString().padStart(2, '0'))

  return dedent`
  TITLE:   GCN CIRCULAR
  NUMBER:  ${circularId}
  SUBJECT: ${subject}
  DATE:    ${YY}/${MM}/${DD} ${hh}:${mm}:${ss} GMT
  FROM:    ${submitter}

  ${body}
  `
}

/** Format a Circular as JSON. */
export function formatCircularJson({ sub, ...props }: Circular) {
  return JSON.stringify(props, null, 2)
}

/** Convert a date to an ISO 8601 string with seconds precision. */
export function formatDateISO(date: number) {
  return new Date(date).toISOString().replace(/\.\d+Z$/, 'Z')
}

/**
 * The maximum length of a Circular subject. Subject lines are roughly
 * equivalent to email subject lines, which have a common-sense limit of about
 * 1000 characters.
 */
export const maxSubjectLength = 1000

/** Return true if the subject is valid, false if it is invalid, or undefined if it is an empty string */
export function subjectIsValid(subject: string) {
  if (subject.length) {
    if (subject.length > maxSubjectLength) return false
    const subjectLowerCase = subject.toLowerCase()
    return (
      !emailIsAutoReply(subject) &&
      (validSubjectKeywords.some((x) =>
        subjectLowerCase.includes(x.toLowerCase())
      ) ||
        parseEventFromSubject(subject))
    )
  }
}

/** Return true if the body is valid, false if it is invalid, or undefined if it is an empty string */
export function bodyIsValid(body: string) {
  if (body.length) return true
}

export function formatIsValid(format: string): format is CircularFormat {
  return (circularFormats as any as string[]).includes(format)
}

export function submitterIsValid(submitter?: string) {
  return Boolean(submitter)
}

export function dateTimeIsValid(date: string) {
  return !Number.isNaN(Date.parse(date))
}

export function emailIsAutoReply(subject: string) {
  const lowercaseSubject = subject.toLowerCase()
  return emailAutoReplyChecklist.some((x) => lowercaseSubject.includes(x))
}

export const validSubjectKeywords = [
  'AGILE',
  'ALMA',
  'AMON',
  'ANTARES',
  'AXP',
  'Baksan Neutrino Observatory Alert',
  'CALET',
  'Chandra',
  'COLIBRI',
  'COLIBRÍ',
  'EP',
  'Fermi',
  'FRB',
  'FXT',
  'GOTO',
  'GRANDMA',
  'GRB',
  'GW',
  'HAWC',
  'HST',
  'IBAS',
  'IceCube',
  'INTEGRAL',
  'IPN',
  'JCMT',
  'KAGRA',
  'KamLAND',
  'KONUS',
  'LIGO',
  'LOFAR',
  'LVC',
  'LVK',
  'LXT',
  'MAGIC',
  'MASTER',
  'MAXI',
  'Nova',
  'NuEM',
  'Pan-STARRS',
  'POLAR',
  'RATIR',
  'SDSS',
  'SFXT',
  'SGR',
  'SN',
  'Super-Kamiokande',
  'Supernova',
  'Suzaku',
  'SVOM',
  'Swift',
  'transient',
  'VLA',
  'VLBI',
  'XRB',
  'XRF',
  'XRT',
  'XTR',
  'Virgo',
  'ZTF',
]

export const emailAutoReplyChecklist = [
  'this is an automatic reply',
  'automatic reply: ',
  'auto reply',
  'autoreply',
  'vacation',
  'out of the office',
  'out of office',
  'out of town',
  'away from my mail',
  'away from his e-mail',
  'away from her e-mail',
  'away from the office',
  'away from his office',
  'away from her office',
  'traveling until',
  'no longer receiving mail',
  'delivery failure notif',
  'mail delivery failure',
  'returned mail',
  'saxzlcnkgzmfpbhvyzsbub',
  'ponse_automatique',
  'off-line re:',
  're: ',
  'fwd: ',
  ' r: ',
  ' ris: ',
  'subject:',
  'draft',
]

export function formatAuthor({
  name,
  affiliation,
  email,
}: {
  name?: string
  affiliation?: string
  email: string
}) {
  if (!name) return email
  else if (!affiliation) return `${name} <${email}>`
  else return `${name} at ${affiliation} <${email}>`
}

export function parseEventFromSubject(value: string) {
  for (const [regexp, normalize] of subjectMatchers) {
    const startsWithMatch = RegExp(`^${regexp.source}`, regexp.flags).exec(
      value
    )
    if (startsWithMatch) return normalize(startsWithMatch)
  }
  for (const [regexp, normalize] of subjectMatchers) {
    const match = regexp.exec(value)
    if (match) return normalize(match)
  }
}

export const eventTypes = [
  'Retraction',
  'GRB',
  'Gamma-ray Transient',
  'GW',
  'SGR',
  'FRB',
  'SN',
  'Nova',
  'Neutrino',
  'X-ray Transient',
  'Afterglow',
  'Optical Transient',
  'Radio Transient',
  'Kilonova',
  'Misc',
] as const

export const eventTypesHumanReadable: Record<
  string,
  { singular: string; plural: string }
> = {
  Retraction: { singular: 'Retraction', plural: 'Retractions' },
  GRB: { singular: 'Gamma-ray Burst', plural: 'Gamma-ray Bursts' },
  'Gamma-ray Transient': {
    singular: 'Gamma-ray Transient',
    plural: 'Gamma-ray Transients',
  },
  GW: { singular: 'Gravitational Wave', plural: 'Gravitational Waves' },
  SGR: { singular: 'Magnetar', plural: 'Magnetars' },
  FRB: { singular: 'Fast Radio Burst', plural: 'Fast Radio Bursts' },
  SN: { singular: 'Supernova', plural: 'Supernovae' },
  Nova: { singular: 'Nova', plural: 'Novae' },
  Neutrino: { singular: 'Neutrino', plural: 'Neutrinos' },
  'X-ray Transient': {
    singular: 'X-ray Transient',
    plural: 'X-ray Transients',
  },
  Afterglow: { singular: 'Afterglow', plural: 'Afterglows' },
  'Optical Transient': {
    singular: 'Optical Transient',
    plural: 'Optical Transients',
  },
  'Radio Transient': {
    singular: 'Radio Transient',
    plural: 'Radio Transients',
  },
  Kilonova: { singular: 'Kilonova', plural: 'Kilonovae' },
  Misc: { singular: 'Miscellaneous', plural: 'Miscellaneous' },
}

export type EventType = (typeof eventTypes)[number]

const eventTypesSortOrder: Record<string, number> = {
  Misc: 1,
  Retraction: 2,
}

export function sortEventTypes(
  types: readonly string[],
  grammaticalNumber: 'singular' | 'plural' = 'singular'
): string[] {
  return [...types].sort((a, b) => {
    const orderDiff =
      (eventTypesSortOrder[a] ?? 0) - (eventTypesSortOrder[b] ?? 0)
    if (orderDiff !== 0) return orderDiff
    const nameA = eventTypesHumanReadable[a]?.[grammaticalNumber] ?? a
    const nameB = eventTypesHumanReadable[b]?.[grammaticalNumber] ?? b
    return nameA.localeCompare(nameB)
  })
}

export function eventTypeIsValid(eventType: string): eventType is EventType {
  return (eventTypes as readonly string[]).includes(eventType)
}

export function eventTypesAreValid(eventTypes?: string[]) {
  return eventTypes?.every(eventTypeIsValid) ?? true
}

export function formatEventTypeSlug(eventType: string): string {
  return slug(eventType).toLowerCase()
}

const eventTypeSlugs: Record<string, EventType> = eventTypes.reduce(
  (map, type) => {
    map[formatEventTypeSlug(type)] = type
    return map
  },
  {} as Record<string, EventType>
)

export function getEventTypeFromSlug(slugParam: string): EventType | undefined {
  return eventTypeSlugs[slugParam]
}

export const eventTypeMatchers: Record<EventType, RegExp[]> = {
  Retraction: [
    /\bRetractions?\b/i,
    /\bnot\s+a\s+(?:GRB|GW|FRB|SN|SGR|neutrino)\b/i,
    /\bprobably\s+not\s+a\b/i,
    /\bis\s+not\b/i,
    /\bare not\b/i,
    /\bDisregard\b/i,
    /\bIgnore\b/i,
    /\bFalse Trigger\b/i,
    /\bNot real\b/i,
    /\bErroneous\b/i,
    /\bDuplicate\b/i,
    /\bMistaken\b/i,
    /\bIncorrect\b/i,
    /\bInvalid\b/i,
    /\bBogus\b/i,
    /\bFake\b/i,
  ],
  GRB: [
    /\bGRB\d{4,8}[A-Z]?\b/i,
    /\bGRBs?\b/i,
    /\bgamma[-\s]?ray[-\s]?bursts?\b/i,
    /\bXRF\d{6}[A-Z]?\b/i,
  ],
  'Gamma-ray Transient': [
    /\bFermi(?:\s?(?:GBM|LAT)|\d{9})?\b/i,
    /\bSwift(?!\s?[:?/-]?(?:XRT|UVOT))\b/i,
    /\bSwift[:?/-]BAT\b/i,
    /\bSVOM(?!\/VT|\/C-GFT)\b/i,
    /\bINTEGRAL\b/i,
    /\bHETE\b/i,
    /\bKONUS\b/i,
    /\bAstroSat\b/i,
    /\bHAWC(?:-\d{6}[A-Za-z])?\b/i,
    /\bGlowbug\b/i,
    /\bTERI\b/i,
    /\bVZLUSAT-2\b/i,
    /\bAvion\b/i,
    /\bBurstCube\b/i,
    /\b239Alferov\b/i,
    /\bGRBAlpha\b/i,
    /\bEIRSAT-1\b/i,
    /\bGRID\b/i,
    /\bHEBS\b/i,
    /\bAGILE\b/i,
    /\bGECAM\b/i,
    /\bHXMT\b/i,
    /\bCALET\b/i,
    /\bBATSE\b/i,
    /\bOSSE\b/i,
    /\bBeppoSAX(?:\s?GRBM)?\b/i,
    /\bSPI\s?ACS\b/i,
    /\bCOMPTEL\b/i,
    /\bBALROG\b/i,
  ],
  GW: [
    /\bGW\d+\b/i,
    /\bGWs?\b/i,
    /\bgravitational[-\s]?waves?\b/i,
    /\bLIGO\b/i,
    /\bVirgo\b/i,
    /\bKAGRA\b/i,
    /\bLISA\b/i,
    /\bGEO600\b/i,
    /\bS\d{6}[a-z]+\b/i,
    /\bGWTC-\d+\b/i,
    /\bFACT\b/i,
  ],
  SGR: [/\bSGR\S*/i, /\bsoft[-\s]?gamma[-\s]?repeaters?\b/i],
  FRB: [
    /\bFRB\s?\d{6,8}[A-Za-z]?\b/i,
    /\bFRBs?\b/i,
    /\bfast[-\s]?radio[-\s]?bursts?\b/i,
    /\bCHIME\b/i,
    /\bDSA-110\b/i,
  ],
  SN: [/\bSN\d{4}[A-Za-z]*\b/i, /\bSNe?\b/i, /\bsuper[-\s]?novae?\b/i],
  Nova: [/\b(?<!super)nova(ae)?\b/i],
  Neutrino: [
    /\bneutrinos?\b/i,
    /\bIceCube(?:-HAWC|-\d+)?\b/i,
    /\bANTARES\b/i,
    /\bKM3NeT\b/i,
    /\bSuper-Kamiokande\b/i,
    /\bSNEWS2\b/i,
  ],
  'X-ray Transient': [
    /(?<!\S)EP(?=\s|:|$)/,
    /\bEPW?[-\s]?\d{6,8}[A-Z]{0,2}\b/i,
    /\bEP-WXT\b/i,
    /\bEP-WXT\d{11}\b/i,
    /\bEP-FXT\b/i,
    /\bX[-\s]?ray(?:\s+transient)?\b/i,
    /\bEinstein\s+Probe\b/i,
    /\bMAXI\s?J\d{4}[+-]\d+/i,
    /\bXRT\b/i,
    /\bXRF\b/i,
    /\bChandra\b/i,
    /\bXMM\b/i,
    /\bNICER\b/i,
    /\bNuSTAR\b/i,
    /\bSwift[:?/-]XRT\b/i,
    /\bSVOM(?!\/VT|\/C-GFT)\b/i,
    /\bSuzaku\b/i,
    /\bBeppoSAX\b/i,
    /\bAstroSat CZTI\b/i,
  ],
  Afterglow: [/\bafterglows?\b/i],
  'Optical Transient': [
    /\bPhotometry\b/i,
    /\bOptical\s+transients?\b/i,
    /\boptical\b(?!\s+upper\s+limits?\b)/i,
    /\bOT\b/i,
    /\bAT\d{4}[a-z]+\b/i,
    /\bHubble\b/i,
    /\bZTF(?:\d{2}[A-Za-z0-9]+)?\b/i,
    /\bMASTER\b/i,
    /\bPan-STARRS\b/i,
    /\bRubin\b/i,
    /\bSVOM\/VT\b/i,
    /\bSVOM\/C-GFT\b/i,
    /\bSwift[:?/-]UVOT\b/i,
    /\bGROND\b/i,
    /\bLCO\b/i,
    /\bGOTO\b/i,
    /\bSOAR\b/i,
    /\bGemini\b/i,
    /\bKeck\b/i,
  ],
  'Radio Transient': [
    /\bRadio\b/i,
    /\bradio[-\s]?transients?\b/i,
    /\bVLA\b/i,
    /\bJVLA\b/i,
    /\bEVLA\b/i,
    /\bVLBI\b/i,
    /\bMeerKAT\b/i,
    /\bATCA\b/i,
    /\bGHz\b/i,
    /\bMHz\b/i,
    /\bGMRT\b/i,
    /\bALMA\b/i,
    /\bASKAP\b/i,
    /\be-MERLIN\b/i,
    /\buGMRT\b/i,
    /\bAllen\b/i,
    /\bAMI-LA\b/i,
    /\bOVRO-LWA\b/i,
    /\bWSRT\b/i,
    /\bLOFAR\b/i,
    /\bMWA\b/i,
    /\bSKA\b/i,
  ],
  Kilonova: [
    /\bkilonovae?\b(?!-\w)/i,
    /\bKN\b/i,
    /\bGW170817\b/i,
    /\bAT2017gfo\b/i,
  ],
  Misc: [],
}

export function parseEventTypeFromSubject(subject: string): EventType[] {
  const matches = (Object.keys(eventTypeMatchers) as EventType[]).filter(
    (eventType) =>
      eventTypeMatchers[eventType].some((pattern) => pattern.test(subject))
  )
  const uniqueMatches = [...new Set(matches)]

  return uniqueMatches.length ? uniqueMatches : ['Misc']
}
