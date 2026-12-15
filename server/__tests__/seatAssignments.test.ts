import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { agentCreatedMessage, assignedSeatId } from '../src/agentMessages.js';
import { createAgentState } from '../src/agentState.js';
import { sessionName } from '../src/providers/hook/claude/conversationTitle.js';
import { readSeatAssignments } from '../src/seatAssignments.js';
import { removeTempDir } from './helpers/removeTempDir.js';

/**
 * A default seat per agent name: seat-assignments.json maps a name (the
 * session name, or a launch Nickname) to a seat. An agent with an assigned
 * seat asks for it every time it appears, so a team started again with
 * `claude --name autogen-architect` sits at the same desk.
 */

const line = (record: Record<string, unknown>) => JSON.stringify(record) + '\n';

describe('seat assignments', () => {
  let dir: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pxl-seat-assign-'));
  });

  afterEach(() => {
    removeTempDir(dir);
  });

  function file(name: string, body: string): string {
    const p = path.join(dir, name);
    fs.writeFileSync(p, body);
    return p;
  }

  function agent(
    id: number,
    sessionTitle: string | undefined,
    extra: { nickname?: string; seatId?: string } = {},
  ) {
    const jsonlFile = file(
      `${id}.jsonl`,
      sessionTitle ? line({ type: 'custom-title', customTitle: sessionTitle }) : '',
    );
    const state = createAgentState({
      id,
      sessionId: `s-${id}`,
      isExternal: true,
      projectDir: dir,
      jsonlFile,
      directoryName: 'AutoGen',
      nickname: extra.nickname,
    });
    if (extra.seatId) state.seatId = extra.seatId;
    return state;
  }

  const seats = { 'autogen-architect': 'chair-lower', Scout: 'chair-scout' };

  describe('readSeatAssignments', () => {
    it('reads name -> seat pairs, keeping only string seats', () => {
      const p = file('seats.json', JSON.stringify({ a: 'chair-1', b: 7, c: '' }));
      expect(readSeatAssignments(p)).toEqual({ a: 'chair-1' });
    });

    it('is empty for a missing or broken file', () => {
      expect(readSeatAssignments(path.join(dir, 'missing.json'))).toEqual({});
      expect(readSeatAssignments(file('bad.json', '{not json'))).toEqual({});
      expect(readSeatAssignments(file('list.json', '["a"]'))).toEqual({});
    });
  });

  describe('assignedSeatId', () => {
    it('finds the seat assigned to the session name', () => {
      expect(assignedSeatId(agent(1, 'autogen-architect'), sessionName, seats)).toBe('chair-lower');
    });

    it('uses the launch Nickname first, as the label does', () => {
      expect(
        assignedSeatId(agent(2, 'autogen-architect', { nickname: 'Scout' }), sessionName, seats),
      ).toBe('chair-scout');
    });

    it('is undefined for an unassigned or unnamed agent', () => {
      expect(assignedSeatId(agent(3, 'autogen-developer'), sessionName, seats)).toBeUndefined();
      expect(assignedSeatId(agent(4, undefined), sessionName, seats)).toBeUndefined();
      expect(assignedSeatId(agent(5, 'autogen-architect'), sessionName, undefined)).toBeUndefined();
    });
  });

  describe('agentCreatedMessage', () => {
    it('asks for the assigned seat, over a seat the agent resumed with', () => {
      const a = agent(6, 'autogen-architect', { seatId: 'chair-old' });
      expect(agentCreatedMessage(6, a, sessionName, seats).seatId).toBe('chair-lower');
    });

    it('keeps the resumed seat when nothing is assigned', () => {
      const a = agent(7, 'autogen-developer', { seatId: 'chair-old' });
      expect(agentCreatedMessage(7, a, sessionName, seats).seatId).toBe('chair-old');
      expect(agentCreatedMessage(7, a, sessionName).seatId).toBe('chair-old');
    });
  });
});
