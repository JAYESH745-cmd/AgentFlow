// app/agent/[agentId]/preview/page.tsx
'use client'
import React, { useContext, useMemo, useState } from 'react'
import { useParams } from 'next/navigation'
import Header from '../../_components/Header'
import '@xyflow/react/dist/style.css';
import { useConvexAuth, useMutation, useQuery } from 'convex/react'
import { api } from '@/convex/_generated/api'
import type { Agent } from '@/types/AgentType'
import { toast } from 'sonner'
import { ReactFlow, Background, BackgroundVariant, Controls, type Edge } from '@xyflow/react';
import { nodeTypes } from '../page';
import { Button } from '@/components/ui/button';
import { RefreshCcwIcon } from 'lucide-react';
import axios from 'axios';
import ChatUi from './_components/ChatUi';
import { Id } from '@/convex/_generated/dataModel';
import { UserDetails } from '@/context/UserData';


const PreviewAgent = () => {
  const { agentId } = useParams()
  const [loading, setLoading] = useState(false);
  const [hasChatDraft, setHasChatDraft] = useState(false);
  const updateAgentConfig = useMutation(api.agent.UpdateAgentConfig)
  
  const { isAuthenticated } = useConvexAuth();
  const { userDetails } = useContext(UserDetails);
  const agentDetails: Agent | undefined = useQuery(api.agent.GetAgentById,
    isAuthenticated && userDetails && typeof agentId === 'string' ? { agentId } : 'skip');


  const flowConfig = useMemo(() => {
    if (!agentDetails) return null;
    const edgeMap = (agentDetails.edge || []).reduce((acc: Record<string, Edge[]>, edge) => {
      if (!acc[edge.source]) acc[edge.source] = [];
      acc[edge.source].push(edge);
      return acc;
    }, {});


    const flow = (agentDetails.node || []).map((node) => {
      const connectedEdges = edgeMap[node.id] || [];
      let next: string | null | Record<string, string | null> = null;


      switch (node.type) {
        case "WhileNode": {
          next = {
            body: connectedEdges.find(e => e.sourceHandle === "body" || !e.sourceHandle)?.target || null,
            exit: connectedEdges.find(e => e.sourceHandle === "exit")?.target || null,
          };
          break;
        }
        case "ApprovalNode": {
          next = {
            approve: connectedEdges.find(e => e.sourceHandle === "if" || e.sourceHandle === "approve")?.target || null,
            reject: connectedEdges.find(e => e.sourceHandle === "else" || e.sourceHandle === "reject")?.target || null,
          };
          break;
        }
        case "IfElseNode": {
          const ifEdge = connectedEdges.find((e) => e.sourceHandle === "if");
          const elseEdge = connectedEdges.find((e) => e.sourceHandle === "else");
          next = {
            if: ifEdge?.target || null,
            else: elseEdge?.target || null,
          };
          break;
        }
        case "AgentNode": {
          if (connectedEdges.length === 1) {
            next = connectedEdges[0].target;
          }
          break;
        }
        case "ApiNode": {
          if (connectedEdges.length === 1) {
            next = connectedEdges[0].target;
          }
          break;
        }
        case "StartNodes": {
          if (connectedEdges.length === 1) {
            next = connectedEdges[0].target;
          }
          break;
        }
        default: {
          if (connectedEdges.length === 1) {
            next = connectedEdges[0].target;
          }
          break;
        }
      }


      return {
        id: node.id,
        type: node.type || '',
        label: node.data?.label || node.type || '',
        settings: node.data?.settings || {},
        next,
      };
    });


    const startNode = agentDetails.node?.find((n) => n.type === "StartNodes");


    const workflowConfig = {
      startNode: startNode?.id || null,
      flow,
    };


    return workflowConfig;
  }, [agentDetails]);


  const GenerateAgentConfig = async () => {
    if (!agentDetails?._id) {
      toast.error('Agent details not loaded');
      return;
    }


    if (!flowConfig) {
      toast.error('Workflow config not generated');
      return;
    }


    try {
      setLoading(true);
      console.log('Generating config for agent:', agentDetails._id);
      
      const response = await axios.post('/api/generate-agent', {
        jsonConfig: flowConfig
      });
      
      
      await updateAgentConfig({
        id: agentDetails._id as Id<"AgentTable">,
        agentToolConfig: response.data  
      });
      
      toast.success('Agent configuration updated!');
      
    } catch (error) {
      toast.error(axios.isAxiosError(error) ? (error.response?.data?.error || 'Failed to generate agent configuration') : 'Failed to generate agent configuration');
    } finally {
      setLoading(false);
    }
  };


  return (
    <div className="h-screen flex flex-col bg-gray-50">
      <Header previewHeader={true} agentDetails={agentDetails} hasUnsavedChanges={hasChatDraft}/>


      <div className='flex-1 grid grid-cols-4 gap-4 p-4 overflow-hidden'>
        {/* Workflow Preview */}
        <div className='col-span-3 border rounded-lg shadow-sm bg-white flex flex-col overflow-hidden'>
          <div className='p-4 border-b bg-gradient-to-r from-blue-50 to-indigo-50'>
            <h2 className='font-semibold text-lg text-gray-800'>Workflow Preview</h2>
            <p className='text-sm text-gray-600 mt-1'>Visual representation of your agent workflow</p>
          </div>
          <div className='flex-1 relative'>
            <ReactFlow
              nodes={agentDetails?.node || []}
              edges={agentDetails?.edge || []}
              fitView
              nodeTypes={nodeTypes}
              nodesDraggable={false}
              nodesConnectable={false}
              elementsSelectable={false}
              panOnDrag={true}
              zoomOnScroll={true}
              zoomOnPinch={true}
            >
              <Background variant={BackgroundVariant.Dots} gap={12} size={1} />
              <Controls />
            </ReactFlow>
          </div>
        </div>


        {/* Chat UI */}
        <div className="col-span-1 min-w-0 border rounded-lg shadow-sm bg-white flex flex-col overflow-hidden">
          <div className='p-4 border-b bg-gradient-to-r from-green-50 to-emerald-50'>
            <h2 className='font-semibold text-lg text-gray-800'>Test Agent</h2>
            <p className='text-sm text-gray-600 mt-1'>Try your workflow</p>
          </div>
          
          {!agentDetails?.agentToolConfig && (
            <div className="p-4 border-b bg-amber-50">
              <Button 
                onClick={GenerateAgentConfig}
                disabled={loading}
                className='w-full'
              >
                <RefreshCcwIcon className={`mr-2 h-4 w-4 ${loading && 'animate-spin'}`} />
                {loading ? 'Loading Agent...' : 'Load Agent'}
              </Button>
              <p className='text-xs text-amber-700 mt-2 text-center'>
                Click to prepare the agent for testing
              </p>
            </div>
          )}
          
          <ChatUi 
            agentDetails={agentDetails} 
            onReloadAgent={GenerateAgentConfig}
            isReloading={loading}
            onUnsavedChange={setHasChatDraft}
          />
        </div>
      </div>
    </div>
  )
}


export default PreviewAgent
