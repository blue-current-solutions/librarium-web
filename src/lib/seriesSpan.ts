// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 FireBall1725

// An omnibus covers a span of a run, not one position: "Vols. 1-3" sits at
// volume one and prints two and three. The server stores and returns the end
// as position_end; these helpers are the client's side of reading and writing
// it, so every surface that shows a series agrees on what a span covers.

/** 3 rather than 3.0, and 4.5 kept. */
export const formatPosition = (pos: number) => (pos % 1 === 0 ? pos.toFixed(0) : pos.toFixed(1))

/** True when an entry covers more than its own position. */
export const hasSpan = (position: number, end?: number | null): end is number =>
  end != null && end > position

/**
 * "1–3" for an omnibus, "1" for an ordinary volume. An en dash, because it is a
 * range; a hyphen reads as a volume numbered "1-3".
 */
export function formatSpan(position: number, end?: number | null): string {
  return hasSpan(position, end)
    ? `${formatPosition(position)}–${formatPosition(end)}`
    : formatPosition(position)
}

/**
 * The positions a set of series entries covers, for deciding which volumes of
 * a run are missing.
 *
 * Each entry covers its own position, every whole volume after it up to its
 * end, and the end itself. Half positions inside a span are not covered: a
 * "Vols. 1-3" says nothing about whether it prints the 2.5 side story. This is
 * the same rule the server counts book_count by, so the header and the list of
 * missing volumes cannot disagree.
 */
export function coveredPositions(entries: ReadonlyArray<{ position: number; position_end?: number | null }>): Set<number> {
  const out = new Set<number>()
  for (const e of entries) {
    out.add(e.position)
    if (!hasSpan(e.position, e.position_end)) continue
    for (let p = Math.ceil(e.position); p <= e.position_end; p++) out.add(p)
    out.add(e.position_end)
  }
  return out
}

/** The last position an entry reaches: its end when it has one. */
export const lastPosition = (e: { position: number; position_end?: number | null }) =>
  hasSpan(e.position, e.position_end) ? e.position_end : e.position

/**
 * Reads an end-volume box for posting. Blank is no span, sent as null so an
 * edit that empties the box clears what was stored.
 */
export function parseSpanEnd(raw: string): number | null {
  const s = raw.trim()
  if (s === '') return null
  const n = Number(s)
  return Number.isFinite(n) ? n : null
}

/**
 * Whether an end box is unusable against its start. Equal is fine: the server
 * stores a span of one as no span. Before the start is refused there, so it is
 * refused here first rather than failing the save.
 */
export function spanEndsBeforeStart(position: string, end: string): boolean {
  const e = parseSpanEnd(end)
  if (e == null || position.trim() === '') return false
  return e < Number(position)
}
