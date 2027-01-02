/*!
 * Copyright © 2023 United States Government as represented by the
 * Administrator of the National Aeronautics and Space Administration.
 * All Rights Reserved.
 *
 * SPDX-License-Identifier: Apache-2.0
 */
import { Form, useFetcher } from '@remix-run/react'
import type { ModalRef } from '@trussworks/react-uswds'
import {
  Button,
  ButtonGroup,
  Grid,
  Icon,
  Modal,
  ModalFooter,
  ModalHeading,
  ModalToggleButton,
} from '@trussworks/react-uswds'
import type { ReactNode, RefObject } from 'react'
import { useEffect, useRef, useState } from 'react'

import type { CircularsEventTypeSubscription } from '../user.email/email_circulars.server'
import type { EmailNotificationVM } from '../user.email/email_notices.server'
import { ReCAPTCHA } from '~/components/ReCAPTCHA'
import TimeAgo from '~/components/TimeAgo'
import { ToolbarButtonGroup } from '~/components/ToolbarButtonGroup'
import { useRecaptchaSiteKey } from '~/root'

const iconClassName = 'margin-y-neg-2px'

/**
 * Shared modal wrapper: handles aria wiring, heading, description,
 * and the renderToPortal workaround.
 */
function CardModal({
  id,
  ariaPrefix,
  modalRef,
  heading,
  description,
  children,
}: {
  id: string
  ariaPrefix: string
  modalRef: RefObject<ModalRef>
  heading: ReactNode
  description: ReactNode
  children?: ReactNode
}) {
  const headingId = `${ariaPrefix}-heading`
  const descriptionId = `${ariaPrefix}-description`
  return (
    <Modal
      id={id}
      ref={modalRef}
      aria-labelledby={headingId}
      aria-describedby={descriptionId}
      renderToPortal={false} // FIXME: https://github.com/trussworks/react-uswds/pull/1890#issuecomment-1023730448
    >
      <ModalHeading id={headingId}>{heading}</ModalHeading>
      <p id={descriptionId}>{description}</p>
      {children}
    </Modal>
  )
}

type NotificationCardProps = Pick<
  EmailNotificationVM,
  'uuid' | 'name' | 'created' | 'recipient'
> & {
  /** Route used by the Edit button's GET form */
  editAction: string
  /** Value of the hidden "intent" field submitted by the Delete modal */
  deleteIntent: string
  /** Optional extra detail lines rendered under the recipient */
  details?: ReactNode
  /** Label + content for the bottom "types" row */
  typesLabel: string
  typesText: string
}

export function NotificationCard({
  uuid,
  name,
  created,
  recipient,
  editAction,
  deleteIntent,
  details,
  typesLabel,
  typesText,
}: NotificationCardProps) {
  const deleteModalRef = useRef<ModalRef>(null)
  const testModalRef = useRef<ModalRef>(null)
  const testConfirmRef = useRef<ModalRef>(null)
  const deleteFetcher = useFetcher()
  const testFetcher = useFetcher()
  const disabled = deleteFetcher.state !== 'idle'
  const testIdle = testFetcher.state === 'idle'
  const [recaptchaValid, setRecaptchaValid] = useState(!useRecaptchaSiteKey())

  useEffect(() => {
    if (
      testFetcher.state === 'idle' &&
      testFetcher.data !== undefined &&
      testModalRef.current
    ) {
      testModalRef.current.toggleModal(undefined, true)
      setRecaptchaValid(false)
      grecaptcha.reset()
    }
  }, [testFetcher.state, testFetcher.data, testModalRef])

  return (
    <>
      <Grid row style={disabled ? { opacity: '50%' } : undefined}>
        <Grid row className="full-width-span">
          <div className="tablet:grid-col flex-fill">
            <div className="segmented-card-headline">
              <h3 className="usa-card__heading margin-right-1">{name}</h3>
              {created > 0 && (
                <p>
                  <small className="text-base-light">
                    Created <TimeAgo time={created} />
                  </small>
                </p>
              )}
            </div>
            <div className="display-flex">
              <small>Recipient: {recipient}</small>
            </div>
            {details}
          </div>
          <div className="tablet:grid-col flex-auto">
            <ToolbarButtonGroup>
              <ModalToggleButton
                opener
                disabled={disabled || !testIdle}
                modalRef={testConfirmRef}
                type="button"
              >
                Test Message
              </ModalToggleButton>
              <Form method="GET" action={editAction}>
                <input type="hidden" name="uuid" value={uuid} />
                <Button type="submit" outline disabled={disabled}>
                  <Icon.Edit role="presentation" className={iconClassName} />
                  Edit
                </Button>
              </Form>
              <ModalToggleButton
                opener
                disabled={disabled}
                modalRef={deleteModalRef}
                type="button"
                className="usa-button--secondary"
              >
                <Icon.Delete role="presentation" className={iconClassName} />
                Delete
              </ModalToggleButton>
            </ToolbarButtonGroup>
          </div>
        </Grid>
        <Grid row className="width-full">
          <small className="notice-types-overflow">
            {typesLabel}: {typesText}
          </small>
        </Grid>
      </Grid>

      <CardModal
        id="modal-delete"
        ariaPrefix="modal-delete"
        modalRef={deleteModalRef}
        heading="Delete Email Notification"
        description={
          <>
            Are you sure that you want to delete the email notification named “
            {name}”?
          </>
        }
      >
        <deleteFetcher.Form method="POST">
          <input type="hidden" name="uuid" value={uuid} />
          <input type="hidden" name="intent" value={deleteIntent} />
          <p>This action cannot be undone.</p>
          <ModalFooter>
            <ModalToggleButton modalRef={deleteModalRef} closer outline>
              Cancel
            </ModalToggleButton>
            <Button data-close-modal type="submit">
              Delete
            </Button>
          </ModalFooter>
        </deleteFetcher.Form>
      </CardModal>

      <CardModal
        id="modal-test"
        ariaPrefix="modal-test"
        modalRef={testModalRef}
        heading="Test Email Notification"
        description={<>A test message has been sent to {recipient}.</>}
      >
        <ModalFooter>
          <ModalToggleButton data-close-modal modalRef={testModalRef} closer>
            OK
          </ModalToggleButton>
        </ModalFooter>
      </CardModal>

      <CardModal
        id="test-confirmation"
        ariaPrefix="modal-confirm"
        modalRef={testConfirmRef}
        heading="Test Email Confirmation"
        description={
          <>
            This will send a generic test email to {recipient}. Do you wish to
            continue?
          </>
        }
      >
        <testFetcher.Form method="POST">
          <ReCAPTCHA onChange={(value) => setRecaptchaValid(Boolean(value))} />
          <ModalFooter>
            <input type="hidden" name="recipient" value={recipient} />
            <input type="hidden" name="intent" value="sendTest" />
            <ButtonGroup>
              <ModalToggleButton
                data-close-modal
                modalRef={testConfirmRef}
                closer
              >
                Cancel
              </ModalToggleButton>
              <Button
                type="submit"
                outline
                data-close-modal
                disabled={!(recaptchaValid && testIdle)}
              >
                <Icon.MailOutline
                  role="presentation"
                  className={iconClassName}
                />
                Send
              </Button>
            </ButtonGroup>
          </ModalFooter>
        </testFetcher.Form>
      </CardModal>
    </>
  )
}

export function EmailNotificationCard({
  uuid,
  name,
  created,
  recipient,
  format,
  noticeTypes,
}: EmailNotificationVM) {
  return (
    <NotificationCard
      uuid={uuid}
      name={name}
      created={created}
      recipient={recipient}
      editAction="edit"
      deleteIntent="delete"
      details={
        <div className="display-flex">
          <small>Notice Format: {format}</small>
        </div>
      }
      typesLabel="Notice Types"
      typesText={noticeTypes.join(', ')}
    />
  )
}

export function CircularEmailNotificationCard({
  uuid,
  name,
  created,
  recipient,
  eventTypes,
}: CircularsEventTypeSubscription) {
  const allCirculars = eventTypes.includes('all')

  return (
    <NotificationCard
      uuid={uuid}
      name={name}
      created={created}
      recipient={recipient}
      editAction="circulars/edit"
      deleteIntent="unsubscribe_EventType_Circulars"
      typesLabel="Event Types"
      typesText={
        allCirculars
          ? 'All Circulars'
          : eventTypes.map((eventType) => eventType).join(', ')
      }
    />
  )
}
