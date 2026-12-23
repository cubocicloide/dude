import { Page } from 'playwright'

/** The Users list and a user's detail page (frontend/src/pages/users/). */
export class UsersPage {
  constructor(private readonly page: Page) {}

  /** The (first) list row that shows `email`. */
  row(email: string) {
    return this.page.getByRole('row').filter({ hasText: email }).first()
  }

  async open(email: string): Promise<void> {
    await this.row(email).click()
    await this.page.waitForLoadState('networkidle')
  }

  /** The detail page's description list, once it shows `email`. */
  details(email: string) {
    return this.page
      .locator('.ant-descriptions')
      .filter({ hasText: email })
      .first()
  }
}
