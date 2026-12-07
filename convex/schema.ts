import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
    UserTable:defineTable({
        name:v.string(),
        email:v.string(),
        authSubject:v.optional(v.string()),
        imageUrl:v.optional(v.string()),
        subscription:v.optional(v.string()),
        token:v.number()


    }),
    AgentTable: defineTable({
        agentId: v.string(),
        name: v.string(),
        config: v.optional(v.any()),
        node:v.optional(v.any()),
        edge:v.optional(v.any()),
        published: v.boolean(),
        userId: v.id('UserTable'),
        agentToolConfig:v.optional(v.any()),
        messages:v.optional(v.any())
    }),
    ConversationTable: defineTable({
        conversationId: v.string(),
        agentId: v.id('AgentTable'),
        userId: v.id('UserTable'),
    }),
    GroqUsage: defineTable({
        events: v.array(v.object({ timestamp: v.number(), tokens: v.number() })),
    }),
    WorkflowRun: defineTable({
        agentId: v.id('AgentTable'),
        userId: v.id('UserTable'),
        status: v.union(v.literal('running'), v.literal('waiting'), v.literal('completed'), v.literal('failed'), v.literal('cancelled')),
        claim: v.optional(v.string()),
        prompt: v.optional(v.string()),
        state: v.optional(v.any()),
        graphHash: v.optional(v.string()),
        signature: v.optional(v.string()),
        updatedAt: v.number(),
    }).index('by_agent', ['agentId'])
}) 


