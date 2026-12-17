import { IWorldOptions, World, setWorldConstructor } from '@cucumber/cucumber'
import { Browser, BrowserContext, Page } from 'playwright'
import type { NarrationLine } from '../tutorials/shared'

export interface ICustomWorld extends World {
  browser: Browser
  context: BrowserContext
  page: Page
  baseUrl: string
  /** Wall-clock ms when the page (and its video) started — narration offsets are relative to it. */
  startedAt: number
  /** Narration lines spoken so far (filled only in tutorial mode, see support/tutorial.ts). */
  narration: NarrationLine[]
}

export class CustomWorld extends World implements ICustomWorld {
  browser!: Browser
  context!: BrowserContext
  page!: Page
  readonly baseUrl: string
  startedAt = 0
  narration: NarrationLine[] = []

  constructor(options: IWorldOptions) {
    super(options)
    // Override with BASE_URL env var in CI or against non-local environments.
    this.baseUrl = process.env.BASE_URL ?? 'http://localhost:5173'
  }
}

setWorldConstructor(CustomWorld)
