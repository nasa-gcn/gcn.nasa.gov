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

import styles from './nested-checkboxes.module.css'

type CheckboxArgs = Parameters<typeof Checkbox>
type CheckboxProps = CheckboxArgs[0]
interface NestedCheckboxProps extends CheckboxProps {
  nodes: CheckboxProps[]
  link?: string
  childOnCheckHandler?: (arg: HTMLInputElement) => void
}

function allTrue(values: boolean[]) {
  return values.every(Boolean)
}

function allSame([first, ...rest]: any[]) {
  return rest.every((value) => value === first)
}

function isExternalLink(link: string): boolean {
  return link.startsWith('https://') || link.startsWith('http://')
}

function NestedCheckboxNode({
  nodes,
  link,
  childOnCheckHandler = () => null,
  ...topLevelNodeProps
}: NestedCheckboxProps) {
  const topLevelRef = useRef<HTMLInputElement>(null)
  const childRefs = useRef<(HTMLInputElement | null)[]>(
    new Array(nodes.length).fill(null)
  )
  const [childValues, setChildValues] = useState(
    nodes.map((node) =>
      Boolean(topLevelNodeProps.defaultChecked || node.defaultChecked)
    )
  )
  const [expanded, setExpanded] = useState(!allSame(childValues))
  const allSelected = allTrue(childValues)

  const external = link && isExternalLink(link)

  function updateParent() {
    if (topLevelRef.current) {
      topLevelRef.current.checked = allSelected
      topLevelRef.current.indeterminate = !allSame(childValues)
    }
  }

  useEffect(updateParent)
  useEffect(() => {
    for (const ref in childRefs.current) {
      const childRef = childRefs.current[ref]
      if (childRef != null) {
        childOnCheckHandler(childRef)
      }
    }
  })

  return (
    <li
      role="treeitem"
      aria-expanded={expanded}
      aria-selected={false}
      onClick={(e) => {
        if (e.target === e.currentTarget) setExpanded(!expanded)
      }}
      className={styles.node}
    >
      <Checkbox
        className="display-inline-block"
        {...topLevelNodeProps}
        label={
          <>
            <span className="padding-right-1">{topLevelNodeProps.label}</span>
            {link && (
              <Link
                className="usa-link"
                to={link}
                target="_blank"
                rel={external ? 'noopener' : undefined}
                onClick={(e) => {
                  e.stopPropagation()
                }}
              >
                Details
              </Link>
            )}
          </>
        }
        inputRef={topLevelRef}
        onClick={() => {
          const checked = !allSelected
          setChildValues(new Array(nodes.length).fill(checked))
          if (topLevelRef.current) {
            topLevelRef.current.indeterminate = false
          }
          childRefs.current.forEach((childRef) => {
            if (childRef) {
              childRef.checked = checked
            }
          })
        }}
      />
      <ul
        hidden={!expanded}
        className={styles.leaf}
        onClick={(e) => e.stopPropagation()}
      >
        {nodes.map((node, index) => (
          <li role="treeitem" key={node.id} aria-selected={false}>
            <Checkbox
              {...node}
              name={topLevelNodeProps.name && allSelected ? '' : node.name}
              defaultChecked={Boolean(
                topLevelNodeProps.defaultChecked || node.defaultChecked
              )}
              inputRef={(instance) => {
                childRefs.current[index] = instance
              }}
              onChange={(e) => {
                const next = [...childValues]
                next[index] = e.target.checked
                setChildValues(next)
                updateParent()
              }}
            />
          </li>
        ))}
      </ul>
    </li>
  )
}

interface NestedCheckboxesProps {
  nodes: NestedCheckboxProps[]
  childOnCheckHandler?: (arg: HTMLInputElement) => void
}

export function NestedCheckboxes({
  nodes,
  childOnCheckHandler,
}: NestedCheckboxesProps) {
  return (
    <ul role="tree" aria-multiselectable>
      {nodes.map((node) => (
        <NestedCheckboxNode
          key={node.id}
          {...node}
          childOnCheckHandler={childOnCheckHandler}
        />
      ))}
    </ul>
  )
}
