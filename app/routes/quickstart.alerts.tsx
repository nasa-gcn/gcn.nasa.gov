/*!
 * Copyright © 2023 United States Government as represented by the
 * Administrator of the National Aeronautics and Space Administration.
 * All Rights Reserved.
 *
 * SPDX-License-Identifier: Apache-2.0
 */
import { Form, Link, useSearchParams } from '@remix-run/react'
import { Button, ButtonGroup, FormGroup, Label } from '@trussworks/react-uswds'
import { useState } from 'react'

import { CircularTopicsCheckboxes } from '~/components/CircularTopicsCheckboxes'
import type { NoticeFormat } from '~/components/NoticeFormat'
import { NoticeFormatInput } from '~/components/NoticeFormat'
import { NoticeTypeCheckboxes } from '~/components/NoticeTypeCheckboxes/NoticeTypeCheckboxes'
import type { BreadcrumbHandle } from '~/root/Title'
import type { SEOHandle } from '~/root/seo'

export const handle: BreadcrumbHandle & SEOHandle = {
  breadcrumb:
    'GCN - Start Streaming GCN Notices and Circulars - Customize Alerts',
  noIndex: true,
}

export default function () {
  const [params] = useSearchParams()
  const alerts = params.getAll('alerts') || undefined
  const [noticeAlertsValid, setNoticeAlertsValid] = useState(false)
  const [circularAlertsValid, setCircularAlertsValid] = useState(false)
  const clientId = params.get('clientId') || undefined
  const defaultFormat =
    (params.get('noticeFormat') as NoticeFormat) || undefined
  const [noticeFormat, setFormat] = useState<NoticeFormat>(
    defaultFormat ?? 'json'
  )

  return (
    <Form method="GET" action="../code">
      <p className="usa-paragraph">
        Choose how you would like your results returned. For Notices, select a
        Format and Notice type for each alert you would like to subscribe to
        (see{' '}
        <Link className="usa-link" to="/missions">
          Missions
        </Link>{' '}
        for details).
      </p>
      <h2>Notices</h2>
      <Label htmlFor="noticeFormat">Notice Format</Label>
      <NoticeFormatInput
        name="noticeFormat"
        value={noticeFormat}
        showJson
        onChange={setFormat}
      />
      <Label htmlFor="noticeTypes">Notice Type</Label>
      <NoticeTypeCheckboxes
        defaultSelected={alerts}
        selectedFormat={noticeFormat}
        validationFunction={setNoticeAlertsValid}
      />
      <h2>Circulars</h2>
      <p className="usa-paragraph">
        GCN Circulars are streamed in JSON format.
      </p>
      <CircularTopicsCheckboxes
        defaultSelected={alerts}
        validationFunction={setCircularAlertsValid}
      />
      <input type="hidden" name="clientId" value={clientId} />
      <FormGroup>
        <ButtonGroup>
          <Link
            to={`../credentials?${params.toString()}`}
            type="button"
            className="usa-button usa-button--outline"
          >
            Back
          </Link>
          <Button
            disabled={!(noticeAlertsValid || circularAlertsValid)}
            type="submit"
          >
            Generate Code
          </Button>
        </ButtonGroup>
      </FormGroup>
    </Form>
  )
}
