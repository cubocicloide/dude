import { Given, Then, When } from '@cucumber/cucumber'
import { CustomWorld } from '../support/world'
import { narrate } from '../support/tutorial'

// ── Background ─────────────────────────────────────────────────────────────

Given('the application is running', async function (this: CustomWorld) {
  try {
    await this.page.goto(this.baseUrl, { timeout: 10_000 })
    await this.page.waitForLoadState('networkidle')
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err)
    const isNetError =
      msg.includes('ERR_CONNECTION_REFUSED') ||
      msg.includes('ECONNREFUSED') ||
      msg.includes('NS_ERROR_CONNECTION_REFUSED')
    if (isNetError) {
      throw new Error(
        `Application is not reachable at ${this.baseUrl}.\n` +
          'Start the stack first:  dude up\n' +
          'Override the URL with:  BASE_URL=<url> pnpm test',
        { cause: err }
      )
    }
    throw err
  }
})

// ── Common assertions ──────────────────────────────────────────────────────

Then('the page title should not be empty', async function (this: CustomWorld) {
  const title = await this.page.title()
  if (!title) throw new Error('Page title is empty')
})

// ── Shared navigation (used by more than one feature) ─────────────────────────

When(
  'I open {string} from the menu',
  async function (this: CustomWorld, name: string) {
    await this.page.getByRole('menuitem', { name }).click()
    await this.page.waitForLoadState('networkidle')
  }
)

When('I open the API reference', async function (this: CustomWorld) {
  // Served by the backend and reached through the dev server's /api proxy.
  await this.page.goto(`${this.baseUrl}/api/docs/`)
  await this.page.getByText('Check service health').first().waitFor()
})

When(
  'I open the {string} section of the API reference',
  async function (this: CustomWorld, tag: string) {
    await this.page.goto(`${this.baseUrl}/api/docs/`)
    await this.page.getByText('Check service health').first().waitFor()
    // The reference renders a tag's operations once its sidebar entry is opened.
    await this.page.getByRole('link', { name: tag, exact: true }).click()
  }
)

When('I go back to the home page', async function (this: CustomWorld) {
  await this.page.goto(this.baseUrl)
  await this.page.waitForLoadState('networkidle')
})

// ── Tutorial narration (see support/tutorial.ts) ────────────────────────────
// No-ops in a normal test run; with TUTORIAL=1 they spotlight, caption and hold.

Given(
  'the narrator says {string}',
  async function (this: CustomWorld, text: string) {
    await narrate(this, text)
  }
)

Given(
  'the narrator points at {string} and says {string}',
  async function (this: CustomWorld, selector: string, text: string) {
    await narrate(this, text, selector)
  }
)
