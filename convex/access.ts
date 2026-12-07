import type { MutationCtx, QueryCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";

type Context = QueryCtx | MutationCtx;

export async function requireUser(ctx: Context) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new Error("Unauthenticated");
  const user = await ctx.db.query("UserTable")
    .filter(q => q.eq(q.field("authSubject"), identity.tokenIdentifier))
    .first();
  if (!user) throw new Error("User account not initialized");
  return user;
}

export async function requireAgent(ctx: Context, id: Id<"AgentTable">) {
  const user = await requireUser(ctx);
  const agent = await ctx.db.get(id);
  if (!agent || agent.userId !== user._id) throw new Error("Agent not found");
  return agent;
}

export async function requireAgentByPublicId(ctx: Context, agentId: string) {
  const user = await requireUser(ctx);
  const agent = await ctx.db.query("AgentTable")
    .filter(q => q.eq(q.field("agentId"), agentId)).first();
  if (!agent || agent.userId !== user._id) throw new Error("Agent not found");
  return agent;
}
