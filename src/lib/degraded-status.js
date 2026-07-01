/*
 * [fork:degraded] Central helpers for the "critical / degraded" feature.
 *
 * Design goal: keep 100% of the degraded-status logic in this single file so
 * that upstream files only ever get tiny, clearly-marked additive edits. This
 * keeps merges with louislam/uptime-kuma almost conflict-free.
 *
 * Concept:
 *   - Every monitor is "critical" by default.
 *   - A NON-critical monitor that fails is displayed as DEGRADED (orange)
 *     instead of DOWN (red).
 *   - The raw heartbeat status stored in the database is left untouched (still
 *     DOWN), so uptime statistics, notifications and resend logic behave
 *     exactly like upstream. "Degraded" is purely a *display / aggregation*
 *     concept derived on the fly.
 */

// Raw heartbeat statuses (mirror of src/util.ts, duplicated here on purpose so
// this module has no hard dependency on the compiled util file).
const DOWN = 0;
const UP = 1;

// New per-monitor effective display status.
export const DEGRADED = 4;

// New status-page overall state (existing ones: ALL_DOWN=0, ALL_UP=1,
// PARTIAL_DOWN=2, MAINTENANCE=3).
export const STATUS_PAGE_DEGRADED = 4;

/**
 * Is this monitor non-critical?
 * Only an explicit false / 0 makes a monitor non-critical. undefined / null /
 * true are all treated as critical so that monitors coming from an older
 * payload keep the upstream behaviour.
 * @param {boolean|number|undefined} critical The monitor.critical flag
 * @returns {boolean} True when the monitor is non-critical
 */
export function isNonCritical(critical) {
    return critical === false || critical === 0;
}

/**
 * Map a raw heartbeat status to the status that should be *displayed*, taking
 * the monitor's criticality into account.
 * @param {number} rawStatus Raw heartbeat status (0..3)
 * @param {boolean|number|undefined} critical The monitor.critical flag
 * @returns {number} Effective status (may be DEGRADED)
 */
export function effectiveStatus(rawStatus, critical) {
    if (Number(rawStatus) === DOWN && isNonCritical(critical)) {
        return DEGRADED;
    }
    return rawStatus;
}

/**
 * Aggregate a list of effective statuses into a single status-page overall
 * state. Precedence (worst wins): MAINTENANCE handled by caller, then
 * DOWN > DEGRADED > UP.
 *
 * Rules requested for this fork:
 *   - a group/page containing a degraded monitor is itself degraded;
 *   - if it contains both a degraded and a hard-down monitor it is down
 *     (down dominates degraded).
 * @param {number[]} statuses List of effective statuses (UP/DOWN/DEGRADED)
 * @param {{ allDown: number, allUp: number, partialDown: number, degraded: number }} states
 *        The numeric constants to return for each aggregate state
 * @returns {number} Aggregate status-page state
 */
export function aggregateStatuses(statuses, states) {
    let hasUp = false;
    let hasDown = false;
    let hasDegraded = false;

    for (const status of statuses) {
        if (status === UP) {
            hasUp = true;
        } else if (status === DEGRADED) {
            hasDegraded = true;
        } else {
            // hard down (critical monitor that failed) or any other non-up state
            hasDown = true;
        }
    }

    // Hard down always dominates.
    if (hasDown) {
        return hasUp || hasDegraded ? states.partialDown : states.allDown;
    }

    // No hard down, but at least one degraded => the whole thing is degraded.
    if (hasDegraded) {
        return states.degraded;
    }

    return states.allUp;
}
