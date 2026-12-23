// Steps for features/users_end_to_end.feature
import { execFileSync } from 'child_process'
import path from 'path'
import { Given, Then, When } from '@cucumber/cucumber'
import { UsersPage } from '../pages/UsersPage'
import { CustomWorld } from '../support/world'

const DEMO_EMAIL = 'ada@example.com'

// Creates the demo user once, straight through the User model (the scaffold has no write route).
// It runs in the backend container (`docker compose exec`), like the project's
// other database chores, so it needs the stack started with `dude up`.
const CREATE_DEMO_USER = `
from sqlmodel import Session, select
from app.core.database import engine
from app.models.user import User

with Session(engine) as session:
    if not session.exec(select(User).where(User.email == "${DEMO_EMAIL}")).first():
        session.add(User(email="${DEMO_EMAIL}", full_name="Ada Lovelace"))
        session.commit()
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
