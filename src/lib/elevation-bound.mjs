// D476 (K-WHITEWASH HF-1) · pure decisions for "elevation is bound to the workspace
// where step-up 2FA completed". Client-safe, no I/O — auth.ts wires them to cookies.
// `_elevWs` is a claim INSIDE the signed session token (never a separate cookie).

/**
 * Read-time half: does an elevated claim hold for the active-workspace cookie value?
 * No stamp, or a cookie that differs from the stamp ⇒ false (fail-closed).
 */
export function elevationHolds(session, activeWsCookie) {
  if (!session || session.isElevated !== true) return false;
  if (session._elevWs == null) return false;
  return Number(activeWsCookie) === session._elevWs;
}

/**
 * Sticky half: writing workspace `nextWsId` must re-sign the session plain when it
 * carries an elevation stamp for a DIFFERENT workspace (switching back later does not
 * restore it). Same workspace ⇒ no-op (a fresh step-up is never stripped).
 */
export function mustEndElevationOnWrite(session, nextWsId) {
  if (!session || session._elevWs == null) return false;
  return session._elevWs !== nextWsId;
}
