/** The react-django background-work answer, shared by scaffold() and the iac commands. */

// The background-work choice. `celery` / `celeryBeat` are the retired boolean
// answers, kept as hidden flag-only aliases so `--celery` / `--celerybeat` and
// existing dude.json files still resolve: an explicit `--tasks` wins over them.
export const TASK_CHOICES = ['none', 'django', 'celery', 'celery-beat'] as const
export type TasksChoice = (typeof TASK_CHOICES)[number]

export function tasksChoice(answers: Record<string, unknown>): TasksChoice {
  const raw = answers.tasks
  if (raw !== undefined && raw !== 'none') {
    const name = String(raw)
    if (!(TASK_CHOICES as readonly string[]).includes(name)) {
      throw new Error(`Unknown --tasks "${name}": choose one of ${TASK_CHOICES.join(', ')}.`)
    }
    return name as TasksChoice
  }
  if (answers.celeryBeat) return 'celery-beat'
  if (answers.celery) return 'celery'
  return 'none'
}
