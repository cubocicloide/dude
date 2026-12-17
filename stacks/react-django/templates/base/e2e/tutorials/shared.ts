/**
 * Tutorial settings shared by the recorder (support/tutorial.ts, loaded by cucumber) and the
 * builder (tutorials/build.ts, plain node). Must not import @cucumber/cucumber: build.ts
 * runs outside a cucumber process.
 */
import { createHash } from 'crypto'
import path from 'path'

export interface NarrationLine {
  /** ms from the start of the scenario's video. */
  at: number
  /** How long the line is held on screen (the voice clip's length, or an estimate). */
  ms: number
  text: string
  /** Cache id of the voice clip (tutorials/.cache/<clip>.mp3). */
  clip: string
}

export const TUTORIAL = process.env.TUTORIAL === '1'
export const CACHE_DIR = path.join(__dirname, '.cache')
export const TIMELINE_DIR = path.join(__dirname, '..', 'reports', 'tutorials')
/** Read at call time: tutorials/build.ts loads ../.env after this module is imported. */
export const voice = () => ({
  id: process.env.ELEVENLABS_VOICE_ID || '21m00Tcm4TlvDq8ikWAM',
  model: process.env.ELEVENLABS_MODEL || 'eleven_multilingual_v2',
})

/** Same file name hooks.ts gives the scenario's video. */
export const safeName = (name: string) => name.replace(/[^a-z0-9]/gi, '_')

/** Clip id — changes when the text, voice or model changes, so stale audio is never reused. */
export const clipId = (text: string) =>
  createHash('sha1')
    .update(`${voice().id}\n${voice().model}\n${text}`)
    .digest('hex')
    .slice(0, 16)
