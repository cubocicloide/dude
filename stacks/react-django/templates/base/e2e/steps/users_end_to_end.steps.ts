// Steps for features/users_end_to_end.feature
import { execFileSync } from 'child_process'
import path from 'path'
import { Given, Then, When } from '@cucumber/cucumber'
import { UsersPage } from '../pages/UsersPage'
import { CustomWorld } from '../support/world'

const DEMO_EMAIL = 'ada@example.com'

// Creates the demo user once, through the users service (apps/users/services.py).
// It is found by its username, the one unique field; the email is not unique, so a
// user of your own with the same email does not stop it.
// It runs in the backend container (`docker compose exec`), like the project's
// other database chores, so it needs the stack started with `dude up`.
const CREATE_DEMO_USER = `
from apps.users.models import User
from apps.users.services import create_user

if not User.objects.filter(username="ada.lovelace").exists():
    create_user(username="ada.lovelace", email="${DEMO_EMAIL}", first_name="Ada", last_name="Lovelace")
`

Given('the demo user exists', function () {
  execFileSync(
    'docker',
    [
      'compose',
      'exec',
      '-T',
      'backend',
      'uv',
      'run',
      'python',
      'manage.py',
      'shell',
      '-c',
      CREATE_DEMO_USER,
    ],
    {
      cwd: path.resolve(__dirname, '..', '..'),
      stdio: 'pipe',
    }
  )
})

Then('I see the demo user in the table', async function (this: CustomWorld) {
  await new UsersPage(this.page).row(DEMO_EMAIL).waitFor()
})

When('I open the demo user', async function (this: CustomWorld) {
  await new UsersPage(this.page).open(DEMO_EMAIL)
})

Then('I see the details of the demo user', async function (this: CustomWorld) {
  await new UsersPage(this.page).details(DEMO_EMAIL).waitFor()
})
