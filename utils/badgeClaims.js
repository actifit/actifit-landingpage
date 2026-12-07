// What a profile owner can claim right now, so the profile can nudge them
// ("N badges ready to claim") before they open the Badges tab.

// Badges wave 1 (GET /badgeProgress/:user): one per family whose next level is
// claimable, plus each limited badge that is claimable, unclaimed and still open.
export function familyClaimableCount (progress, catalog, now = Date.now()) {
  if (!progress || progress.status !== 'success') return 0
  let n = 0
  for (const f of progress.families || []) {
    if (f && f.next && f.next.claimable) n++
  }
  const closes = {}
  for (const l of (catalog && catalog.limited) || []) closes[l.id] = Date.parse(l.claim_until)
  for (const l of progress.limited || []) {
    if (!l || l.claimed || !l.claimable) continue
    // the bot already refuses a closed claim; without the catalog, trust it
    if (closes[l.id] !== undefined && !(now <= closes[l.id])) continue
    n++
  }
  return n
}

// Rewarded activity reports: level L needs more than rules[L-1][0] rewarded
// reports (rules are [maxCount, level] pairs, as in calcScore on the profile).
export function activityLevelTarget (rules, level) {
  const top = rules.length ? Number(rules[rules.length - 1][1]) : 0
  if (!(level >= 1 && level <= top)) return null
  return Number(rules[level - 1][0]) + 1
}

// Highest rewarded-activity level the user has claimed (0 = none).
export function activityClaimedLevel (badges, prefix) {
  let max = 0
  for (const b of badges || []) {
    if (!b || typeof b.badge !== 'string' || !b.badge.startsWith(prefix)) continue
    const lvl = parseInt(b.badge.slice(prefix.length), 10)
    if (lvl > max) max = lvl
  }
  return max
}
