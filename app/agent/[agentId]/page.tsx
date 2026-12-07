'use client'
import React, { useCallback, useContext, useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import Header from '../_components/Header'
import { ReactFlow, applyNodeChanges, applyEdgeChanges, addEdge, Background, BackgroundVariant, MiniMap, Controls, Panel } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import StartNodes from '../_customNodes/StartNodes';
import AgentNode from '../_customNodes/AgentNode';
import EndNode from '../_customNodes/EndNodes';
import ElseNode from '../_customNodes/ElseNode'
import WhileNode from '../_customNodes/WhileNode';
import ApprovalNode from '../_customNodes/ApprovalNode';
import ApiNode from '../_customNodes/ApiNode';
import AgentToolsPanel, { AgentTools } from '../_components/AgentToolsPanel';
import { useWorkflow, type WorkflowNode } from '@/context/WorkflowContext';
import type { NodeChange, EdgeChange, Connection, NodeMouseHandler } from '@xyflow/react';
import { useConvex, useConvexAuth } from 'convex/react';
import { api } from '@/convex/_generated/api';
import { Agent } from '@/types/AgentType';
import { useMutation } from 'convex/react';
import { toast } from 'sonner';
import SettingPanel from '../_components/SettingPanel';
import { Id } from '@/convex/_generated/dataModel';
import { UserDetails } from '@/context/UserData';
import { workflowSnapshot } from '@/lib/workflow-snapshot';
import { splitConnection } from '@/lib/workflow-connections';

export const nodeTypes = {
  StartNodes: StartNodes,
  AgentNode: AgentNode,
  EndNode: EndNode,
  IfElseNode: ElseNode,
  WhileNode: WhileNode,
  ApprovalNode: ApprovalNode,
  ApiNode: ApiNode,
}

function AgentBuilder() {
  const {addedNode, setAddedNode, nodeEdges, setNodeEdges, selectedNode, setSelectedNode} = useWorkflow();
  const {agentId} = useParams();
  const UpdateAgentDetail = useMutation(api.agent.UpdateDetails);
  const [agentDetails, setAgentDetails] = useState<Agent>();
  const [loadError, setLoadError] = useState(false);
  const [savedWorkflow, setSavedWorkflow] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [hasDraft, setHasDraft] = useState(false);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [insertType, setInsertType] = useState('AgentNode');

  const convex = useConvex();
  const { isAuthenticated } = useConvexAuth();
  const { userDetails } = useContext(UserDetails);
  const isInitialLoad = savedWorkflow === null;
  const hasUnsavedChanges = !isInitialLoad && workflowSnapshot(addedNode, nodeEdges) !== savedWorkflow;

  
  useEffect(() => {
    if (typeof agentId === 'string' && isAuthenticated && userDetails) {
      let cancelled = false;
      convex.query(api.agent.GetAgentById, { agentId })
        .then(result => {
          if (cancelled) return;
          const nodes = result.node?.length ? result.node : [{ id: 'start', position: { x: 0, y: 0 }, data: { label: 'Start' }, type: 'StartNodes' }];
          const edges = result.edge || [];
          setAddedNode(nodes);
          setNodeEdges(edges);
          setSelectedNode(undefined);
          setAgentDetails(result);
          setSavedWorkflow(workflowSnapshot(nodes, edges));
        })
        .catch(() => { if (!cancelled) { setLoadError(true); toast.error('Failed to load workflow'); } });
      return () => { cancelled = true; };
    }
  }, [agentId, isAuthenticated, userDetails, convex, setAddedNode, setNodeEdges, setSelectedNode]);

  const SaveNodesAndEdges = async() => {
    if (hasDraft) { toast.error('Apply the node settings before saving the workflow.'); return false; }
    if (!agentDetails?._id) {
      toast.error('Cannot save: Agent details not loaded');
      return false;
    }
    
    setIsSaving(true);
    const snapshot = workflowSnapshot(addedNode, nodeEdges);
    try {
      await UpdateAgentDetail({
        id: agentDetails._id  as Id<"AgentTable">,
        nodes: addedNode,
        edges: nodeEdges
      })
      setSavedWorkflow(snapshot);
      toast.success("Workflow saved. Load the agent again in Preview to use the changes.")
      return true;
    } catch {
      
      toast.error("Could not save. If a workflow is running or waiting for approval, finish or cancel it in Preview first.")
      return false;
    } finally {
      setIsSaving(false);
    }
  }
  
  const onNodesChange = useCallback(
    (changes: NodeChange<WorkflowNode>[]) => {
      if (selectedNode && changes.some(change => change.type === 'remove' && change.id === selectedNode.id)) {
        setSelectedNode(undefined);
        setHasDraft(false);
      }
      setAddedNode(nodes => applyNodeChanges(changes, nodes));
    },
    [selectedNode, setAddedNode, setSelectedNode],
  );
  
  const onEdgesChange = useCallback(
    (changes: EdgeChange[]) => {
      setNodeEdges(edges => applyEdgeChanges(changes, edges));
    },
    [setNodeEdges],
  );
  
  const onConnect = useCallback(
    (params: Connection) => {
      setNodeEdges(edges => addEdge(params, edges));
    },
    [setNodeEdges],
  );

  const onNodeClick: NodeMouseHandler<WorkflowNode> = useCallback((_event, node) => {
    if (selectedNode?.id === node.id) return;
    if (hasDraft && !window.confirm('Discard unapplied node edits?')) return;
    setHasDraft(false);
    setSelectedNode(node);
  }, [hasDraft, selectedNode, setSelectedNode]);

  const clearSelection = () => {
    if (hasDraft && !window.confirm('Discard unapplied node edits?')) return;
    setHasDraft(false);
    setSelectedNode(undefined);
    setSelectedEdgeId(null);
  };

  const selectedEdge = nodeEdges.find(edge => edge.id === selectedEdgeId);
  const removeConnection = () => {
    if (!selectedEdge || !window.confirm('Delete this connection?')) return;
    setNodeEdges(edges => edges.filter(edge => edge.id !== selectedEdge.id));
    setSelectedEdgeId(null);
  };
  const insertNode = () => {
    if (!selectedEdge) return;
    const tool = AgentTools.find(item => item.type === insertType && item.type !== 'EndNode');
    const source = addedNode.find(node => node.id === selectedEdge.source);
    const target = addedNode.find(node => node.id === selectedEdge.target);
    if (!tool || !source || !target) { toast.error('Could not find the connection. Select it again.'); return; }
    const nodeId = `${tool.id}-${crypto.randomUUID()}`;
    const node: WorkflowNode = {
      id: nodeId,
      position: { x: (source.position.x + target.position.x) / 2, y: (source.position.y + target.position.y) / 2 },
      data: { label: tool.name, bgColor: tool.bgColor, id: tool.id, type: tool.type },
      type: tool.type,
    };
    const [first, second] = splitConnection(selectedEdge, nodeId, tool.type, crypto.randomUUID(), crypto.randomUUID());
    setAddedNode(nodes => [...nodes, node]);
    setNodeEdges(edges => edges.flatMap(edge => edge.id === selectedEdge.id ? [first, second] : [edge]));
    setSelectedEdgeId(null);
    toast.success(tool.type === 'WhileNode' || tool.type === 'IfElseNode' || tool.type === 'ApprovalNode'
      ? 'Node inserted. Connect its other path and configure its settings.'
      : 'Node inserted. Configure its settings, then save the workflow.');
  };

  if (loadError) return <div className="p-5">Could not load this workflow.</div>;
  if (isInitialLoad) return <div className="p-5">Loading workflow...</div>;

  return (
    <div>
      <Header agentDetails={agentDetails} hasUnsavedChanges={hasUnsavedChanges || hasDraft} hasUnappliedChanges={hasDraft} isSaving={isSaving} onSave={SaveNodesAndEdges}/>
      <div style={{ width: '100%', height: '90vh' }} inert={isSaving}>
        <ReactFlow
          nodes={addedNode || []}
          edges={nodeEdges || []}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          onNodeClick={onNodeClick}
          onEdgeClick={(_event, edge) => setSelectedEdgeId(edge.id)}
          onPaneClick={clearSelection}
          onBeforeDelete={async () => window.confirm('Delete the selected nodes or connections? This cannot be undone.')}
          fitView
          nodeTypes={nodeTypes}
        >
          <MiniMap />
          <Controls/>
          <Background variant={BackgroundVariant.Dots} gap={12} size={1} />
          <Panel position='bottom-center'>
            {selectedEdge ? (
              <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-white p-3 shadow" aria-label="Connection options">
                <span className="text-sm font-medium">Selected connection</span>
                <label htmlFor="insert-node-type" className="sr-only">Node to insert</label>
                <select id="insert-node-type" value={insertType} onChange={event => setInsertType(event.target.value)} className="rounded-md border px-2 py-1 text-sm">
                  {AgentTools.filter(tool => tool.type !== 'EndNode').map(tool => <option key={tool.type} value={tool.type}>{tool.name}</option>)}
                </select>
                <button type="button" onClick={insertNode} className="rounded-md bg-blue-600 px-3 py-1 text-sm text-white">Insert node</button>
                <button type="button" onClick={removeConnection} className="rounded-md border border-red-300 px-3 py-1 text-sm text-red-700">Delete connection</button>
                <button type="button" onClick={() => setSelectedEdgeId(null)} className="rounded-md px-2 py-1 text-sm">Close</button>
              </div>
            ) : <div className="rounded-lg bg-white/90 px-3 py-2 text-xs text-gray-600 shadow">Click a connection to insert a node or delete it.</div>}
          </Panel>
          <Panel position='top-left'>
            <AgentToolsPanel/>
          </Panel>
          <Panel position='top-right'>
            <SettingPanel onDraftChange={setHasDraft}/>
          </Panel>
          <Panel position='top-center'>
            <div style={{ 
              display: 'inline-flex', 
              alignItems: 'center',
              gap: '12px',
              background: 'white',
              padding: '8px 16px',
              borderRadius: '10px',
              boxShadow: '0 2px 8px rgba(0, 0, 0, 0.08)',
              border: '1px solid #e5e7eb'
            }}>
              <button 
                onClick={SaveNodesAndEdges}
                disabled={isSaving || !hasUnsavedChanges || hasDraft}
                style={{
                  padding: '10px 24px',
                  background: hasUnsavedChanges ? '#3b82f6' : '#f3f4f6',
                  color: hasUnsavedChanges ? 'white' : '#9ca3af',
                  border: 'none',
                  borderRadius: '8px',
                  cursor: (isSaving || !hasUnsavedChanges || hasDraft) ? 'not-allowed' : 'pointer',
                  fontWeight: '600',
                  fontSize: '14px',
                }}
              >
                {isSaving ? 'Saving...' : 'Save Workflow'}
              </button>
              
              {hasDraft && !isSaving && <span className="text-sm text-amber-600">Apply node edits first</span>}
              {hasUnsavedChanges && !hasDraft && !isSaving && (
                <span style={{ 
                  color: '#f59e0b',
                  fontSize: '14px',
                  fontWeight: '500',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px'
                }}>
                  <span style={{ 
                    width: '6px', 
                    height: '6px', 
                    background: '#f59e0b', 
                    borderRadius: '50%',
                  }}></span>
                  Unsaved changes
                </span>
              )}
              
              {!hasUnsavedChanges && !hasDraft && !isInitialLoad && !isSaving && (
                <span style={{ 
                  color: '#10b981',
                  fontSize: '14px',
                  fontWeight: '500',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px'
                }}>
                  <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                    <path d="M13.5 4.5L6 12L2.5 8.5" stroke="#10b981" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                  All changes saved
                </span>
              )}
            </div>
          </Panel>
        </ReactFlow>
      </div>
    </div>
  )
}

export default function AgentBuilderPage() {
  const { agentId } = useParams();
  return <AgentBuilder key={String(agentId)} />;
}
