/*!
 * Copyright © 2023 United States Government as represented by the
 * Administrator of the National Aeronautics and Space Administration.
 * All Rights Reserved.
 *
 * SPDX-License-Identifier: Apache-2.0
 */
import type { LoaderFunctionArgs } from '@remix-run/node'
import { Form, Link, useLoaderData } from '@remix-run/react'
import {
  Button,
  ButtonGroup,
  Checkbox,
  FormGroup,
} from '@trussworks/react-uswds'
import { useState } from 'react'

import { getUser } from './_auth/user.server'
import { getClientCredential } from './user.credentials/client_credentials.server'
import { ClientSampleCode } from '~/components/ClientSampleCode'
import { Tab, Tabs } from '~/components/tabs'
import { formatAndNoticeTypeToTopic } from '~/lib/utils'
import type { BreadcrumbHandle } from '~/root/Title'
import type { SEOHandle } from '~/root/seo'

export const handle: BreadcrumbHandle & SEOHandle = {
  breadcrumb: 'Get Sample Code',
  noIndex: true,
}

export async function loader({ request }: LoaderFunctionArgs) {
  const user = await getUser(request)
  if (!user) throw new Response(null, { status: 403 })
  const { clientId, noticeFormat, ...rest } = Object.fromEntries(
    new URL(request.url).searchParams
  )
  const hasAllCirculars = 'gcn.circulars' in rest
  const noticeTypes = Object.keys(rest).filter(
    (key) => !(hasAllCirculars && key.startsWith('gcn.circulars.'))
  )
  const clientCredentialProps = await getClientCredential(clientId, user.sub)
  return {
    noticeFormat,
    noticeTypes,
    ...clientCredentialProps,
  }
}

export default function () {
  const {
    name: clientName,
    client_id: clientId,
    client_secret: clientSecret,
    noticeFormat,
    noticeTypes,
  } = useLoaderData<typeof loader>()

  const topics = noticeTypes.map((noticeType) =>
    formatAndNoticeTypeToTopic(noticeFormat, noticeType)
  )

  const listTopics = false
  const [deduplicate, setDeduplicate] = useState(false)
  const hasMultipleCircularTopics =
    topics.filter((topic) => topic.startsWith('gcn.circulars')).length > 1

  const deduplicateCheckbox = hasMultipleCircularTopics && (
    <Checkbox
      id="deduplicate"
      name="deduplicate"
      className="margin-bottom-2"
      checked={deduplicate}
      onChange={(e) => setDeduplicate(e.target.checked)}
      label="Deduplicate Circulars"
      labelDescription="Skip duplicate Circulars received across multiple event-type sub-topics."
    />
  )

  const sampleCodeProps = {
    clientName,
    clientId,
    clientSecret,
    topics,
    listTopics,
    deduplicate: hasMultipleCircularTopics && deduplicate,
    deduplicateCheckbox,
  }

  return (
    <>
      <Tabs>
        <Tab label="Python">
          <ClientSampleCode {...sampleCodeProps} language="py" />
        </Tab>
        <Tab label="Node.js (ESM)">
          <ClientSampleCode {...sampleCodeProps} language="mjs" />
        </Tab>
        <Tab label="Node.js (CommonJS)">
          <ClientSampleCode {...sampleCodeProps} language="cjs" />
        </Tab>
        <Tab label="C/C++">
          <ClientSampleCode {...sampleCodeProps} language="c" />
        </Tab>
        <Tab label="C#">
          <ClientSampleCode {...sampleCodeProps} language="cs" />
        </Tab>
        <Tab label="Java">
          <ClientSampleCode {...sampleCodeProps} language="java" />
        </Tab>
        <Tab label="Rust">
          <ClientSampleCode {...sampleCodeProps} language="rs" />
        </Tab>
        <Tab label="PySpark">
          <ClientSampleCode {...sampleCodeProps} language="pyspark" />
        </Tab>
      </Tabs>
      <Form method="GET" action="../alerts">
        <input type="hidden" name="clientId" value={clientId} />
        <input type="hidden" name="noticeFormat" value={noticeFormat} />
        {noticeTypes.map((notice) => (
          <input key={notice} type="hidden" name="alerts" value={notice} />
        ))}
        <FormGroup>
          <ButtonGroup>
            <Button type="submit" className="usa-button--outline">
              Back
            </Button>
            <Link to="/user/credentials">
              <Button type="button">Done</Button>
            </Link>
          </ButtonGroup>
        </FormGroup>
      </Form>
    </>
  )
}
