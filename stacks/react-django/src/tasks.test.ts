import { describe, expect, it } from 'vitest'
import { tasksChoice } from './tasks.js'

describe('tasksChoice', () => {
  it('maps the retired celery booleans when --tasks is absent or none', () => {
    expect(tasksChoice({})).toBe('none')
    expect(tasksChoice({ celery: true })).toBe('celery')
    expect(tasksChoice({ celery: true, celeryBeat: true })).toBe('celery-beat')
    expect(tasksChoice({ tasks: 'none', celeryBeat: true })).toBe('celery-beat')
  })

  it('lets an explicit --tasks win over the aliases', () => {
    expect(tasksChoice({ tasks: 'django', celery: true })).toBe('django')
  })

  it('rejects an unknown choice instead of scaffolding silently', () => {
    expect(() => tasksChoice({ tasks: 'celary' })).toThrow(/Unknown --tasks "celary"/)
  })
})
