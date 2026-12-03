"use client";

import * as React from "react";

import {
  CountdownText,
  daysUntil,
  type CountdownProps,
} from "@/components/site/mdx/countdown-text";

const noop = () => () => {};

/**
 * `<Countdown to="2027-03-07" label="the Paris half" />`: days until (or
 * since) a date, in any MDX body or timeline entry. Pages are prerendered,
 * so a count made on the server goes stale; the server renders the date and
 * the reader's browser counts the days.
 */
export function Countdown(props: CountdownProps) {
  const days = React.useSyncExternalStore(
    noop,
    () => daysUntil(props.to),
    () => null,
  );
  return <CountdownText {...props} days={days} />;
}
