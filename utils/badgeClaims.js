// Rewarded-activity badge helpers for the profile's Badges tab. (How many badges can be
// claimed comes from the bot: GET /badgeClaimable/:user, the same count the apps show.)

// Rewarded activity reports: level L needs more than rules[L-1][0] rewarded
// reports (rules are [maxCount, level] pairs, as in calcScore on the profile).
export function activityLevelTarget (rules, level) {
  const top = rules.length ? Number(rules[rules.length - 1][1]) : 0
  if (!(level >= 1 && level <= top)) return null
  return Number(rules[level - 1][0]) + 1
}

// Lowest rewarded-activity level (1..top) the user does not hold yet; 0 once all are held.
// Levels can be held out of order (the old profile had a claim button per level, and the
// bot's /claimBadge accepts any earned level), so a gap below the highest one is offered
// first, as the bot's /badgeClaimable count and the Android app do.
export function activityNextLevel (badges, prefix, top = 10) {
  const held = new Set()
  for (const b of badges || []) {
    if (b && typeof b.badge === 'string' && b.badge.startsWith(prefix)) held.add(b.badge.slice(prefix.length))
  }
  for (let lvl = 1; lvl <= top; lvl++) if (!held.has(String(lvl))) return lvl
  return 0
}
