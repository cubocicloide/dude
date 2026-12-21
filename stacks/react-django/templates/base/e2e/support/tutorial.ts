/**
 * Tutorial mode for the e2e suite — the recording half of `dude tutorials`.
 *
 * A tutorial is an ordinary scenario tagged `@tutorial` that also uses the narration steps
 * from steps/common.steps.ts:
 *
 *   * the narrator says "…"
 *   * the narrator points at "<selector>" and says "…"
 *
 * In a normal test run (`dude test --e2e`) those steps only check that the target exists: no
 * overlay, no waiting. `dude tutorials` runs the @tutorial scenarios with TUTORIAL=1: each line
 * spotlights its target, shows the line as a caption and holds for as long as its voice clip
 * lasts. The CLI does the rest (voice-over, ffmpeg, docs page); the contract is:
 *
 *   TUTORIAL=1                 tutorial mode on
 *   TUTORIAL_DURATIONS=<file>  JSON { line text → ms to hold }; missing lines get an estimate
 *   TUTORIAL_TIMELINE_DIR=<d>  one JSON per scenario: { name, video, narration[] }
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs'
import path from 'path'
import { After } from '@cucumber/cucumber'
import type { Page } from 'playwright'
import type { CustomWorld } from './world'

export interface NarrationLine {
  /** ms from the start of the scenario's video. */
  at: number
  /** How long the line is held on screen. */
  ms: number
  text: string
}

const TUTORIAL = process.env.TUTORIAL === '1'
const PAUSE_MS = 400

let holds: Record<string, number> | undefined

/** The voice clip's length when there is one, else ~2.7 words per second. */
function holdMs(text: string): number {
  if (!holds) {
    const file = process.env.TUTORIAL_DURATIONS
    holds =
      file && existsSync(file)
        ? (JSON.parse(readFileSync(file, 'utf8')) as Record<string, number>)
        : {}
  }
  const words = text.trim().split(/\s+/).length
  return holds[text] ?? Math.max(2500, Math.round((words / 2.7) * 1000))
}

async function showOverlay(
  page: Page,
  text: string,
  box: { x: number; y: number; width: number; height: number } | null
) {
  await page.evaluate(
    ({ text, box }) => {
      document.getElementById('__tutorial')?.remove()
      // Dev-only widgets (React Query devtools button) stay out of the video. Add your own here.
      if (!document.getElementById('__tutorial_hide')) {
        const hide = document.createElement('style')
        hide.id = '__tutorial_hide'
        hide.textContent = '.tsqd-parent-container{display:none!important}'
        document.head.appendChild(hide)
      }
      const root = document.createElement('div')
      root.id = '__tutorial'
      root.style.cssText =
        'position:fixed;inset:0;pointer-events:none;z-index:2147483647'
      if (box) {
        const pad = 8
        const spot = document.createElement('div')
        spot.style.cssText =
          `position:fixed;left:${box.x - pad}px;top:${box.y - pad}px;` +
          `width:${box.width + pad * 2}px;height:${box.height + pad * 2}px;` +
          'border-radius:8px;outline:3px solid #1677ff;box-shadow:0 0 0 9999px rgba(0,0,0,.45)'
        root.appendChild(spot)
      }
      const caption = document.createElement('div')
      caption.textContent = text
      caption.style.cssText =
        'position:fixed;left:50%;bottom:32px;transform:translateX(-50%);max-width:80%;' +
        'padding:12px 20px;border-radius:8px;background:rgba(0,0,0,.8);color:#fff;' +
        'font:500 20px/1.4 system-ui,sans-serif;text-align:center'
      root.appendChild(caption)
      document.body.appendChild(root)
    },
    { text, box }
  )
}

/** Speak one line. Outside tutorial mode it only checks the target exists. */
export async function narrate(
  world: CustomWorld,
  text: string,
  selector?: string
): Promise<void> {
  const target = selector ? world.page.locator(selector).first() : undefined
  if (!TUTORIAL) {
    await target?.waitFor()
    return
  }
  if (target) await target.scrollIntoViewIfNeeded()
  await showOverlay(
    world.page,
    text,
    target ? await target.boundingBox() : null
  )
  const ms = holdMs(text)
  world.narration.push({ at: Date.now() - world.startedAt, ms, text })
  await world.page.waitForTimeout(ms + PAUSE_MS)
  await world.page.evaluate(() =>
    document.getElementById('__tutorial')?.remove()
  )
}

After({ tags: '@tutorial' }, async function (this: CustomWorld, scenario) {
  if (!TUTORIAL || !this.narration.length) return
  const dir =
    process.env.TUTORIAL_TIMELINE_DIR || path.join('reports', 'tutorials')
  mkdirSync(dir, { recursive: true })
  const name = scenario.pickle.name
  // Same file name hooks.ts gives the scenario's video.
  const safeName = name.replace(/[^a-z0-9]/gi, '_')
  writeFileSync(
    path.join(dir, `${safeName}.json`),
    JSON.stringify(
      { name, video: `${safeName}.webm`, narration: this.narration },
      null,
      2
    )
  )
})
