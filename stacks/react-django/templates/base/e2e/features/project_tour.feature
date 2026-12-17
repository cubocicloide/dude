# Narrated tutorial — `pnpm --dir e2e tutorials` records it and builds
# docs/docs/tutorials/project-tour.mp4 (voice-over from ElevenLabs, captions in .vtt).
# It is also a normal e2e scenario: `dude test --e2e` runs it with the narration skipped.
#
# Edit, replace or delete it freely. Add your own with the create-tutorial skill.

@tutorial
Feature: Project tour

  Background:
    Given the application is running

  Scenario: Project tour
    * the narrator says "Welcome to your new dude project. This short tour shows what was scaffolded for you."
    * the narrator points at "text=Welcome to your dude project" and says "This home page is a React app built with Vite and Ant Design. Replace it with your own screens."
    * the narrator points at "text=Backend health" and says "This card calls the Django REST API. A green badge means the backend is up and answering."
    Then the backend reports it is online
    * the narrator points at "[aria-label=increment]" and says "The counter keeps its value in a Zustand store, the shared client state of the frontend."
    When I click the "increment" button
    And I click the "increment" button
    * the narrator points at "role=menuitem >> text=Users" and says "The sidebar lists every top-level page. Let's open Users."
    When I open "Users" from the menu
    Then I see the users table
    * the narrator points at ".ant-table" and says "This table loads users from the API, through the typed client that dude api sync generates."
    * the narrator says "To add a page, ask your coding agent for the create-page skill. To record a video like this one, use create-tutorial."
