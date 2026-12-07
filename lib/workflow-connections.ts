import type { Edge } from '@xyflow/react';

// Preserve the original branch and target handles when splitting a connection.
export function splitConnection(edge: Edge, nodeId: string, nodeType: string, firstId: string, secondId: string): [Edge, Edge] {
  const continuation = nodeType === 'WhileNode' ? 'body' :
    nodeType === 'IfElseNode' || nodeType === 'ApprovalNode' ? 'if' : null;
  return [
    { ...edge, id: firstId, target: nodeId, targetHandle: null, selected: false },
    { ...edge, id: secondId, source: nodeId, sourceHandle: continuation, selected: false },
  ];
}
