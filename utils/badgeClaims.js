// Rewarded-activity badge helpers for the profile's Badges tab. (How many badges can be
// claimed comes from the bot: GET /badgeClaimable/:user, the same count the apps show.)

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
