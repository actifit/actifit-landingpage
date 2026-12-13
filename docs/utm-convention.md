# UTM convention for shared actifit.io links

Every actifit.io link that leaves the site (shared by a person, posted by us, or used in an ad) carries UTM tags, so Google Analytics 4 can tell which shares, posts and ads bring visitors. Use lowercase values made only of letters, digits, `_`, `-` and `.` (`@` is accepted too, for challenge round ids such as `def_daily_focus@2026-12-12`; it is sent as `%40`).

| Tag | Meaning | Values |
|---|---|---|
| `utm_source` | Where the link was posted, when known; otherwise how it left the page | `copy` (copied link), `share` (multi-network share widget), `native` (phone share sheet), `x`, `whatsapp`, `telegram`, `facebook`, `instagram`, `discord`, `hive`, `android`, `ios`, `newsletter` |
| `utm_medium` | The kind of traffic. GA4 files `social` under **Organic Social** and `paid_social` from a social source under **Paid Social**; any other value lands in **Unassigned**, so do not invent new ones | `social` (shared by a person, or posted by our own accounts on social networks or Hive), `paid_social` (ads), `email` (newsletters) |
| `utm_campaign` | What was shared | `post_share`, `referral`, `free_signup`, `arena_invite`, `arena_checkin`, `arena_broadcast`, `blog_article`, or the ad or campaign name (for example `hold_strong_2027`) |
| `utm_content` | Optional: the item | post permlink, challenge id, ad name or variant |

## In use on the website

| Link | Tags |
|---|---|
| Post / report card X button | `utm_source=x&utm_medium=social&utm_campaign=post_share` |
| Post / report page share buttons | `utm_source=share&utm_medium=social&utm_campaign=post_share` |
| Post / report / comment "copy link" | `utm_source=copy&utm_medium=social&utm_campaign=post_share` |
| Referral link (copy / share buttons) | `utm_source=copy` or `share`, `utm_medium=social&utm_campaign=referral` |
| Free referral links | `utm_source=copy&utm_medium=social&utm_campaign=free_signup` |
| Arena "Invite friends" (with #628) | `?referrer=<user>&utm_source=<channel>&utm_medium=social&utm_campaign=arena_invite&utm_content=<challenge or series id>` |

The canonical URL of every page is its path only, so tagged links never create duplicate pages for search engines. Use `withUtm()` from [utils/utm.js](../utils/utm.js) for new links.

## Apps (Android / iOS)

Same tags. The phone share sheet hides which app the user picked, so `utm_source` is the platform: `android` or `ios`. The Arena invite link is:

```
https://actifit.io/arena/<challenge id, URI-encoded>?referrer=<sharer>&utm_source=android&utm_medium=social&utm_campaign=arena_invite&utm_content=<challenge id, URI-encoded>
```

## Meta ads

In each ad's **URL parameters** field:

```
utm_source={{site_source_name}}&utm_medium=paid_social&utm_campaign={{campaign.name}}&utm_content={{ad.name}}
```

Keep campaign and ad names lowercase with `_` instead of spaces, so they read cleanly in GA4. Meta fills `{{site_source_name}}` with `fb`, `ig`, `msg` or `an`; clicks from Messenger (`msg`) and Audience Network (`an`) may land in GA4's Paid Other rather than Paid Social. Check the first campaign's channel report.

## Our own posts (Hive, X, Discord, Panoply social copy)

- **Hive posts and Arena broadcasts by our accounts:** `utm_source=hive&utm_medium=social&utm_campaign=arena_broadcast` (or `blog_article`), and `utm_content=<challenge id or permlink>`.
- **Panoply social copy:** generate the copy after the article is published, so it carries the real link. Tag it `utm_source=<network>&utm_medium=social&utm_campaign=blog_article&utm_content=<permlink>`.

## Not tagged yet

- **The Arena check-in share text** (`— join me: actifit.io/arena`). The bot's Spotlight quality check strips this exact prefill. A query string after `actifit.io/arena` would survive the stripping, and its words would let a reply that is only the prefill pass the check, so the bot must strip a tagged link first.
- **Links in push notifications.** The apps open these inside the app, so they never reach the website's analytics as visits.
