import { v } from 'convex/values';
import { mutation, query } from './_generated/server';
import { requireAgentByPublicId, requireUser } from './access';
import type { MutationCtx, QueryCtx } from './_generated/server';
import type { Id } from './_generated/dataModel';

export const activeRun = async (ctx: QueryCtx | MutationCtx, agentId: Id<'AgentTable'>) => {
  const runs = await ctx.db.query('WorkflowRun').withIndex('by_agent', q => q.eq('agentId', agentId)).order('desc').take(50);
  return runs.find(run => run.status === 'waiting' || run.status === 'running');
};

export const getActive = query({
  args: { agentId: v.string() },
  handler: async (ctx, { agentId }) => {
    const agent = await requireAgentByPublicId(ctx, agentId);
    const run = await activeRun(ctx, agent._id);
    return run ? { id: run._id, status: run.status, prompt: run.prompt, updatedAt: run.updatedAt } : null;
  },
});

export const create = mutation({
  args: { agentId: v.string(), claim: v.string() },
  handler: async (ctx, { agentId, claim }) => {
    const agent = await requireAgentByPublicId(ctx, agentId);
    const user = await requireUser(ctx);
    if (await activeRun(ctx, agent._id)) throw new Error('A workflow is already running or waiting for approval.');
    return await ctx.db.insert('WorkflowRun', { agentId: agent._id, userId: user._id, status: 'running', claim, updatedAt: Date.now() });
  },
});

export const pause = mutation({
  args: { runId: v.id('WorkflowRun'), claim: v.string(), prompt: v.string(), state: v.any(), graphHash: v.string(), signature: v.string() },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const run = await ctx.db.get(args.runId);
    if (!run || run.userId !== user._id || run.status !== 'running' || run.claim !== args.claim) throw new Error('Workflow run is no longer active.');
    await ctx.db.patch(run._id, { status: 'waiting', claim: undefined, prompt: args.prompt, state: args.state, graphHash: args.graphHash, signature: args.signature, updatedAt: Date.now() });
  },
});

export const claimApproval = mutation({
  args: { runId: v.id('WorkflowRun'), claim: v.string() },
  handler: async (ctx, { runId, claim }) => {
    const user = await requireUser(ctx);
    const run = await ctx.db.get(runId);
    if (!run || run.userId !== user._id || run.status !== 'waiting' || !run.signature || !run.graphHash || !run.state) throw new Error('Approval is no longer available.');
    await ctx.db.patch(run._id, { status: 'running', claim, prompt: undefined, updatedAt: Date.now() });
    return { agentId: run.agentId, state: run.state, graphHash: run.graphHash, signature: run.signature };
  },
});

export const finish = mutation({
  args: { runId: v.id('WorkflowRun'), claim: v.string(), status: v.union(v.literal('completed'), v.literal('failed')) },
  handler: async (ctx, { runId, claim, status }) => {
    const user = await requireUser(ctx);
    const run = await ctx.db.get(runId);
    if (!run || run.userId !== user._id || run.status !== 'running' || run.claim !== claim) throw new Error('Workflow run is no longer active.');
    await ctx.db.patch(runId, { status, claim: undefined, state: undefined, graphHash: undefined, signature: undefined, prompt: undefined, updatedAt: Date.now() });
  },
});

export const cancel = mutation({
  args: { runId: v.id('WorkflowRun') },
  handler: async (ctx, { runId }) => {
    const user = await requireUser(ctx);
    const run = await ctx.db.get(runId);
    if (!run || run.userId !== user._id || (run.status !== 'waiting' && (run.status !== 'running' || Date.now() - run.updatedAt < 600_000))) throw new Error('This run cannot be cancelled yet.');
    await ctx.db.patch(runId, { status: 'cancelled', claim: undefined, prompt: undefined, state: undefined, signature: undefined, graphHash: undefined, updatedAt: Date.now() });
  },
});
