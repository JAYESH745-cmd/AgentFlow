import {v} from 'convex/values'
import { mutation, query } from './_generated/server'
import { requireAgent, requireAgentByPublicId, requireUser } from './access'
import { createTemplateWorkflow, getAgentTemplate } from '../lib/agent-templates'
import { activeRun } from './workflowRuns'


export const createAgent = mutation({
    args: {
        name: v.string(),
        agentId: v.string(),
        userId: v.id('UserTable'),
        templateId: v.optional(v.string()),
    },
    handler: async (ctx, args) => {
        const user = await requireUser(ctx);
        if (user._id !== args.userId) throw new Error('Forbidden');
        if (await ctx.db.query('AgentTable').filter(q => q.eq(q.field('agentId'), args.agentId)).first()) {
            throw new Error('Agent ID already exists');
        }
        const template = args.templateId ? getAgentTemplate(args.templateId) : undefined;
        if (args.templateId && !template) throw new Error('Unknown template');
        const workflow = template ? createTemplateWorkflow(template) : undefined;
        const result = ctx.db.insert("AgentTable", {
            name: args.name,
            agentId: args.agentId,
            published: false,
            userId:args.userId,
            ...(workflow ? { node: workflow.nodes, edge: workflow.edges } : {}),
        })
        return result
    }
})

export const GetUserAgents = query({
    args: {
        userId: v.id('UserTable')
    },
    handler: async (ctx, args) => {
        const user = await requireUser(ctx);
        if (user._id !== args.userId) throw new Error('Forbidden');
        const result = ctx.db.query('AgentTable')
            .filter(q => q.eq(q.field('userId'),args.userId))
            .order('desc')
            .collect()
        return result
    }
})

export const GetAgentById = query({
    args: {
        agentId: v.string()
    },
    handler: async (ctx, args) => {
        return await requireAgentByPublicId(ctx, args.agentId);
    }
})
export const UpdateDetails = mutation({
    args:{
        id:v.id('AgentTable'),
        nodes:v.any(),
        edges:v.any()
    },
    handler:async(ctx,args)=>{
        await requireAgent(ctx, args.id);
        if (await activeRun(ctx, args.id)) throw new Error('Cancel or finish the active workflow before saving changes.');
        await ctx.db.patch(args.id,{
            edge:args.edges,
            node:args.nodes,
            // The generated runtime configuration must be rebuilt after edits.
            agentToolConfig: undefined,
        })
    }
})

export const UpdateAgentConfig = mutation({
    args:{
        id:v.id('AgentTable'),
        agentToolConfig:v.any()
    },
    handler:async(ctx,args)=>{
        await requireAgent(ctx, args.id);
        if (await activeRun(ctx, args.id)) throw new Error('Cancel or finish the active workflow before reloading the agent.');
        await ctx.db.patch(args.id,{
            agentToolConfig: args.agentToolConfig
        })
    }
})

export const SaveMessage = mutation({
    args: {
        agentId: v.string(),
        role: v.string(),
        content: v.string(),
        timestamp: v.number()
    },
    handler: async (ctx, args) => {
        const agent = await requireAgentByPublicId(ctx, args.agentId);
        
        if (!agent) {
            throw new Error('Agent not found');
        }

        const currentMessages = agent.messages || [];
        const newMessage = {
            role: args.role,
            content: args.content,
            timestamp: args.timestamp
        };

        await ctx.db.patch(agent._id, {
            messages: [...currentMessages, newMessage]
        });

        return newMessage;
    }
})


export const GetMessages = query({
    args: {
        agentId: v.string()
    },
    handler: async (ctx, args) => {
        const agent = await requireAgentByPublicId(ctx, args.agentId);
        
        return agent?.messages || [];
    }
})


export const ClearMessages = mutation({
    args: {
        agentId: v.string()
    },
    handler: async (ctx, args) => {
        const agent = await requireAgentByPublicId(ctx, args.agentId);
        
        if (!agent) {
            throw new Error('Agent not found');
        }

        await ctx.db.patch(agent._id, {
            messages: []
        });

        return { success: true };
    }
})
