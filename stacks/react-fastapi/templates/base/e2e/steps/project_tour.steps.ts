// Steps for features/project_tour.feature (narration steps live in common.steps.ts).
import { Then, When } from '@cucumber/cucumber'
import { CustomWorld } from '../support/world'

Then('the backend reports it is online', async function (this: CustomWorld) {
  await this.page.getByText('online', { exact: true }).waitFor()
})

When(
  'I click the {string} button',
  async function (this: CustomWorld, name: string) {
    await this.page.getByRole('button', { name }).click()
  }
)

Then('I see the users table', async function (this: CustomWorld) {
  await this.page.locator('.ant-table').waitFor()
})
