import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { agentCreatedMessage, existingAgentNicknames } from '../src/agentMessages.js';
import { createAgentState } from '../src/agentState.js';
import { claudeProvider } from '../src/providers/hook/claude/claude.js';
import { sessionName } from '../src/providers/hook/claude/conversationTitle.js';
import { removeTempDir } from './helpers/removeTempDir.js';

/**
 * A session the user named (`claude --name en-developer`, or /rename) labels
 * its agent when the agent has no Nickname: three agents of one Directory
 * started outside the office then read "ESFuse · en-architect", not three
 * times the same Directory with whatever character each was given.
 */

const line = (record: Record<string, unknown>) => JSON.stringify(record) + '\n';

describe('session name as label', () => {
  let dir: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pxl-session-name-'));
  });

  afterEach(() => {
    removeTempDir(dir);
  });

  function transcript(name: string, body: string): string {
    const file = path.join(dir, `${name}.jsonl`);
    fs.writeFileSync(file, body);
    return file;
  }

  function agent(id: number, jsonlFile: string, nickname?: string) {
    return createAgentState({
      id,
      sessionId: `s-${id}`,
      isExternal: true,
      projectDir: dir,
      jsonlFile,
      directoryName: 'ESFuse',
      nickname,
    });
  }

  describe('sessionName', () => {
    it('reads the name the user gave the session, the newest one winning', () => {
      const file = transcript(
        'named',
        line({ type: 'custom-title', customTitle: 'en-developer' }) +
          line({ type: 'ai-title', aiTitle: 'Fix the export poll' }),
      );
      expect(sessionName(file)).toBe('en-developer');
      fs.appendFileSync(file, line({ type: 'custom-title', customTitle: 'en-dev-2' }));
      expect(sessionName(file)).toBe('en-dev-2');
    });

    it('ignores generated titles and prompts: only a name the user gave counts', () => {
      const file = transcript(
        'unnamed',
        line({ type: 'ai-title', aiTitle: 'Fix the export poll' }) +
          line({ type: 'last-prompt', lastPrompt: 'hi' }),
      );
      expect(sessionName(file)).toBeUndefined();
    });

    it('is undefined for a transcript not written yet', () => {
      expect(sessionName(path.join(dir, 'missing.jsonl'))).toBeUndefined();
    });

    it('is offered by the Claude provider', () => {
      expect(claudeProvider.sessionName).toBe(sessionName);
    });
  });

  describe('agentCreatedMessage', () => {
    it('labels an agent with no Nickname by its session name', () => {
      const file = transcript('a', line({ type: 'custom-title', customTitle: 'en-reviewer' }));
      expect(agentCreatedMessage(1, agent(1, file), sessionName).nickname).toBe('en-reviewer');
    });

    it('keeps a Nickname the agent was launched with', () => {
      const file = transcript('b', line({ type: 'custom-title', customTitle: 'en-reviewer' }));
      expect(agentCreatedMessage(2, agent(2, file, 'Scout'), sessionName).nickname).toBe('Scout');
    });

    it('sends no Nickname when the session has no name, or reading it fails', () => {
      const file = transcript('c', line({ type: 'ai-title', aiTitle: 'Generated' }));
      expect(agentCreatedMessage(3, agent(3, file), sessionName).nickname).toBeUndefined();
      const throws = () => {
        throw new Error('unreadable');
      };
      expect(agentCreatedMessage(3, agent(3, file), throws).nickname).toBeUndefined();
    });

    it('changes nothing when no session name reader is given', () => {
      const file = transcript('d', line({ type: 'custom-title', customTitle: 'en-reviewer' }));
      expect(agentCreatedMessage(4, agent(4, file)).nickname).toBeUndefined();
    });
  });

  describe('existingAgentNicknames', () => {
    it('fills in session names on a reload, so a name written after creation shows', () => {
      const named = transcript('e', line({ type: 'custom-title', customTitle: 'en-architect' }));
      const unnamed = transcript('f', line({ type: 'ai-title', aiTitle: 'Generated' }));
      const agents: [number, ReturnType<typeof agent>][] = [
        [5, agent(5, named)],
        [6, agent(6, unnamed)],
        [7, agent(7, named, 'Scout')],
      ];
      expect(existingAgentNicknames(agents, sessionName)).toEqual({
        5: 'en-architect',
        7: 'Scout',
      });
    });
  });
});
