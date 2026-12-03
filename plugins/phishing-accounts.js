// Loads @hiveio's phishing blacklist as the site opens, so it is usually in place before
// any post or comment shows (components/PhishingGuard.vue). Never blocks the page.
import { loadPhishingAccounts } from '~/utils/phishingAccounts'

export default () => { loadPhishingAccounts() }
