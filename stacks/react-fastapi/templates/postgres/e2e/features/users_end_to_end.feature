# Narrated tutorial — `dude tutorials` records it and builds
# docs/docs/tutorials/users-end-to-end.mp4 (voice-over from ElevenLabs, captions in .vtt).
# It is also a normal e2e scenario: `dude test --e2e` runs it with the narration skipped.
#
# Edit, replace or delete it freely. Add your own with the create-tutorial skill.

@tutorial
Feature: Users, end to end

  Background:
    Given the application is running

  Scenario: Users, end to end
    Given the demo user exists
    * the narrator says "This tutorial follows one screen all the way down: from the page, through the API, to the database."
    When I open "Users" from the menu
    Then I see the demo user in the table
    # frontend/src/pages/users/index.tsx :: UsersPage — useQuery + getUsers from @/openapi/api/users
    * the narrator points at ".ant-table" and says "The Users page is frontend/src/pages/users/index.tsx. It loads the list through the typed API client, with React Query."
    # backend/app/routers/users.py :: get_users → UsersQueries.get_all (app/queries/users.py) over the User model
    * the narrator points at ".ant-table" and says "On the backend, the router in app/routers/users.py answers that call. Its query in app/queries/users.py reads the User model from Postgres."
    * the narrator points at "text=ada@example.com" and says "Every row opens its user. Let's open Ada."
    When I open the demo user
    Then I see the details of the demo user
    # frontend/src/pages/users/[id]/index.tsx :: getUser(id); app/routers/users__id.py → 404 on an unknown id
    * the narrator points at ".ant-descriptions" and says "The detail page asks a second route, app/routers/users__id.py, for one user by id. An unknown id comes back as a 404, and the page shows User not found."
    When I open the "Users" section of the API reference
    * the narrator points at "text=Retrieve a user" and says "Both calls are documented in the API reference. The typed client is generated from this same schema, and dude api review checks that the two still match."
    * the narrator says "To build a screen like this one, watch the Adding a feature tutorial."
