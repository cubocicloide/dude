/**
 * Tutorial mode for the e2e suite.
 *
 * A tutorial is an ordinary scenario tagged `@tutorial` that also uses the narration steps
 * from steps/common.steps.ts:
 *
 *   * the narrator says "…"
 *   * the narrator points at "<selector>" and says "…"
 *
 * In a normal test run (`dude test --e2e`) those steps cost nothing: no overlay, no waiting.
 * With TUTORIAL=1 (set by `pnpm tutorials`, see tutorials/build.ts) each line spotlights its
 * target, shows the line as a caption, holds for as long as the voice-over takes, and is written
 * to reports/tutorials/<scenario>.json so build.ts can lay the audio over the recorded video.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs'
import path from 'path'
import { After } from '@cucumber/cucumber'
import type { Page } from 'playwright'
import type { CustomWorld } from './world'
import {
  CACHE_DIR,
  TIMELINE_DIR,
  TUTORIAL,
  clipId,
  safeName,
} from '../tutorials/shared'

const PAUSE_MS = 400

/** Measured clip lengths written by build.ts; falls back to ~2.7 words/s with no voice-over. */
function holdMs(clip: string, text: string): number {
  const manifest = path.join(CACHE_DIR, 'durations.json')
  if (existsSync(manifest)) {
    const ms = (
      JSON.parse(readFileSync(manifest, 'utf8')) as Record<string, number>
    )[clip]
    if (ms) return ms
  }
  const words = text.trim().split(/\s+/).length
  return Math.max(2500, Math.round((words / 2.7) * 1000))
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
  const clip = clipId(text)
  const ms = holdMs(clip, text)
  world.narration.push({ at: Date.now() - world.startedAt, ms, text, clip })
  await world.page.waitForTimeout(ms + PAUSE_MS)
  await world.page.evaluate(() =>
    document.getElementById('__tutorial')?.remove()
  )
}

After({ tags: '@tutorial' }, async function (this: CustomWorld, scenario) {
  if (!TUTORIAL || !this.narration.length) return
  mkdirSync(TIMELINE_DIR, { recursive: true })
  const name = scenario.pickle.name
  writeFileSync(
    path.join(TIMELINE_DIR, `${safeName(name)}.json`),
    JSON.stringify(
      { name, video: `${safeName(name)}.webm`, narration: this.narration },
      null,
      2
    )
  )
})
