/** `dude iac logs` — tail a service's CloudWatch logs. */
import type { StackCommandDef } from '@cubocicloide/dude'
import { ecsServices, projectName, run } from '../../../../shared.js'
import { envArg, hasIac, requireEnv, requireIac, resolveProfile } from '../../lib/terraform.js'
import { tfOutputRaw, tfvarsValue } from '../../lib/terraform.js'

export const iacLogsCommand: StackCommandDef = {
  available: hasIac,
  description: "Tail a service's CloudWatch logs (aws logs tail).",
  args: {
    ...envArg,
    service: {
      type: 'string',
      description:
        'Which service to tail: backend (default), frontend; worker with background tasks, beat with Celery beat.',
    },
    since: {
      type: 'string',
      description: 'How far back to start (e.g. 15m, 2h, 1d). Default: 15m.',
    },
    follow: { type: 'boolean', description: 'Keep streaming new log events (like tail -f).' },
  },
  async run({ projectRoot, args }) {
    if (!requireIac(projectRoot)) process.exit(1)
    const env = requireEnv(projectRoot, args)
    const profile = resolveProfile(projectRoot, args, env)

    const which = String(args.service ?? 'backend')
    const services = ecsServices(projectRoot)
    if (!services.includes(which)) {
      process.stderr.write(
        `\n  ✗  No "${which}" service in this project (it has: ${services.join(', ')}).\n\n`,
      )
      process.exit(1)
    }

    // Log groups follow the scaffold convention /ecs/<project>-<env>-<service>.
    const group = `/ecs/${projectName(projectRoot)}-${env}-${which}`
    const region =
      tfOutputRaw(projectRoot, 'region', profile) || tfvarsValue(projectRoot, env, 'region')

    const cliArgs = ['logs', 'tail', group, '--since', String(args.since ?? '15m')]
    if (args.follow) cliArgs.push('--follow')
    if (region) cliArgs.push('--region', region)
    process.exit(run('aws', cliArgs, projectRoot, profile))
  },
}
