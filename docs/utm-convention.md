# UTM convention for shared actifit.io links

Every actifit.io link that leaves the site (shared by a person, posted by us, or used in an ad) carries UTM tags, so Google Analytics 4 can tell which shares, posts and ads bring visitors. Use lowercase values made only of letters, digits, `_`, `-` and `.`.

| Tag | Meaning | Values |
|---|---|---|
| `utm_source` | Where the link was posted | `copy` (copied link), `share` (multi-network share widget), `native` (phone share sheet), `x`, `whatsapp`, `telegram`, `facebook`, `instagram`, `discord`, `hive`, `android`, `ios`, `newsletter` |
| `utm_medium` | Who put it there | `share` (a user shared it), `social` (our own social accounts), `paid_social` (ads), `hive` (our own Hive posts), `notification` (push and in-app) |
| `utm_campaign` | What was shared | `post_share`, `referral`, `free_signup`, `arena_invite`, `arena_checkin`, `arena_broadcast`, `blog_article`, or the ad or campaign name (for example `hold_strong_2027`) |
| `utm_content` | Optional: the item | post permlink, challenge id, ad name or variant |

## In use on the website

| Link | Tags |
|---|---|
| Post / report share buttons | `utm_source=share&utm_medium=share&utm_campaign=post_share` |
| Post / report / comment "copy link" | `utm_source=copy&utm_medium=share&utm_campaign=post_share` |
| Referral link (copy / share buttons) | `utm_source=copy` or `share`, `utm_medium=share&utm_campaign=referral` |
| Free referral links | `utm_source=copy&utm_medium=share&utm_campaign=free_signup` |
| Arena "Invite friends" | `?referrer=<user>&utm_source=<channel>&utm_medium=share&utm_campaign=arena_invite&utm_content=<challenge id>` |

The canonical URL of every page is its path only, so tagged links never create duplicate pages for search engines. Use `withUtm()` from [utils/utm.js](../utils/utm.js) for new links.

## Apps (Android / iOS)

Same tags, with `utm_source=android` or `utm_source=ios`. The Arena invite link is:

```
https://actifit.io/arena/<challenge id, URI-encoded>?referrer=<sharer>&utm_source=android&utm_medium=share&utm_campaign=arena_invite&utm_content=<challenge id, URI-encoded>
```

## Meta ads

In each ad's **URL parameters** field:

```
utm_source={{site_source_name}}&utm_medium=paid_social&utm_campaign={{campaign.name}}&utm_content={{ad.name}}
```

Keep campaign and ad names lowercase with `_` instead of spaces, so they read cleanly in GA4.

## Our own posts (Hive, X, Discord, Panoply social copy)

- **Hive posts and Arena broadcasts by our accounts:** `utm_source=hive&utm_medium=hive&utm_campaign=arena_broadcast` (or `blog_article`), and `utm_content=<challenge id or permlink>`.
- **Panoply social copy:** generate the copy after the article is published, so it carries the real link. Tag it `utm_source=<network>&utm_medium=social&utm_campaign=blog_article&utm_content=<permlink>`.

## Not tagged yet

- **The Arena check-in share text** (`— join me: actifit.io/arena`). The bot's Spotlight scoring recognises this exact text, so the bot must accept a tagged link before the website and apps change it.
- **Links in push notifications.** The apps open these inside the app, so they never reach the website's analytics as visits.
