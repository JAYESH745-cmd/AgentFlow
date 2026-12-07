import { v } from "convex/values";
import { query } from "./_generated/server";
import { requireAgent, requireUser } from "./access";

export const GetConversationById=query({
    args:{
        agentId:v.id("AgentTable"),
        userId:v.id("UserTable")
    },
    handler:async(ctx , args)=>{
        const user = await requireUser(ctx);
        if (user._id !== args.userId) throw new Error("Forbidden");
        await requireAgent(ctx, args.agentId);
        const result = await ctx.db.query("ConversationTable")
        .filter(q=>q.and(q.eq(q.field("agentId"),args.agentId),
        q.eq(q.field("userId"),args.userId)))
        .collect();
        return result[0];

    }
})
