import type { AgentWorktree, AgentWorktreeChanged } from '../../core/src/messages.js';
import type { SeatAssignments } from './seatAssignments.js';
import type { AgentState } from './types.js';

/** Reads the name the user gave a session from its transcript
 *  (HookProvider.sessionName). */
export type SessionNameReader = (transcriptPath: string) => string | undefined;

/**
 * The Nickname the office shows for an agent: the one it was launched with,
 * else the name the user gave its session (`claude --name en-developer`), so
 * agents started outside the office are told apart by role. The session name
 * is read for the message only, never stored as the agent's Nickname.
 */
export function agentNickname(
  agent: AgentState,
  readSessionName?: SessionNameReader,
): string | undefined {
  if (agent.nickname) return agent.nickname;
  try {
    return readSessionName?.(agent.jsonlFile) || undefined;
  } catch {
    return undefined; // no transcript yet
  }
}

/** The seat assigned to the agent's name (its Nickname, else its session
 *  name: the name its label shows), if any. The office seats it there when
 *  the seat is free, and otherwise as usual. */
export function assignedSeatId(
  agent: AgentState,
  readSessionName?: SessionNameReader,
  seats?: SeatAssignments,
): string | undefined {
  if (!seats) return undefined;
  const name = agentNickname(agent, readSessionName);
  return name ? seats[name] : undefined;
}

/**
 * The `agentCreated` message announcing an agent to the office: one builder
 * for both surfaces, so a field added here reaches both. `seatId` is the seat
 * a resumed agent asks for (only the standalone launcher sets it).
 */
export function agentCreatedMessage(
  id: number,
  agent: AgentState,
  readSessionName?: SessionNameReader,
  seats?: SeatAssignments,
): Record<string, unknown> {
  return {
    type: 'agentCreated',
    id,
    directoryName: agent.directoryName,
    isExternal: agent.isExternal || undefined,
    isTeammate: agent.leadAgentId !== undefined || undefined,
    teammateName: agent.agentName,
    parentAgentId: agent.leadAgentId,
    teamName: agent.teamName,
    hooksOnly: agent.hooksOnly || undefined,
    palette: agent.palette,
    repeat: agent.repeat,
    seatId: assignedSeatId(agent, readSessionName, seats) ?? agent.seatId,
    // The office shows name and branch; the folder stays server-side.
    worktree: officeWorktree(agent),
    nickname: agentNickname(agent, readSessionName),
    launchedBy: agent.launchedBy,
  };
}

/** An agent's Worktree as the office sees it: name and branch (the folder
 *  stays server-side). */
function officeWorktree(agent: AgentState): AgentWorktree | undefined {
  return agent.worktree && { name: agent.worktree.name, branch: agent.worktree.branch };
}

/** `agentWorktreeChanged`: the agent moved, and now runs in this Worktree
 *  (or in none). */
export function agentWorktreeChangedMessage(id: number, agent: AgentState): AgentWorktreeChanged {
  const worktree = officeWorktree(agent);
  return { type: 'agentWorktreeChanged', id, ...(worktree ? { worktree } : {}) };
}

/**
 * `existingAgents.worktrees`: the Worktree of every agent that runs in one,
 * keyed by id, so a reload or reconnect keeps each card's marker and branch.
 * One builder for both surfaces, like agentCreatedMessage.
 */
export function existingAgentWorktrees(
  agents: Iterable<[number, AgentState]>,
): Record<number, AgentWorktree> {
  const out: Record<number, AgentWorktree> = {};
  for (const [id, agent] of agents) {
    const worktree = officeWorktree(agent);
    if (worktree) out[id] = worktree;
  }
  return out;
}

/**
 * `existingAgents.nicknames`: the Nickname of every agent that has one (see
 * agentNickname), keyed by id, so a reload or reconnect keeps it on the card
 * and label, and picks up a session name written after the agent appeared.
 * One builder for both surfaces, like existingAgentWorktrees.
 */
export function existingAgentNicknames(
  agents: Iterable<[number, AgentState]>,
  readSessionName?: SessionNameReader,
): Record<number, string> {
  const out: Record<number, string> = {};
  for (const [id, agent] of agents) {
    const nickname = agentNickname(agent, readSessionName);
    if (nickname) out[id] = nickname;
  }
  return out;
}
