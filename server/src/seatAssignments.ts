import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

import { PIXEL_AGENTS_DIR } from './constants.js';

/** Default seats by agent name: a session name (`claude --name
 *  autogen-architect`) or a launch Nickname, mapped to a seat uid of the
 *  layout. Hand-edited; kept out of config.json, whose reader drops keys it
 *  does not know. */
export type SeatAssignments = Record<string, string>;

export function seatAssignmentsPath(): string {
  return path.join(os.homedir(), PIXEL_AGENTS_DIR, 'seat-assignments.json');
}

/** The assignments in `filePath`; empty when the file is missing or broken. */
export function readSeatAssignments(filePath: string = seatAssignmentsPath()): SeatAssignments {
  try {
    const parsed: unknown = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return Object.fromEntries(
      Object.entries(parsed).filter(
        (entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1] !== '',
      ),
    );
  } catch {
    return {};
  }
}
