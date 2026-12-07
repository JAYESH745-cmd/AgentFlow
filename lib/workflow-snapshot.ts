import type { Edge, Node } from '@xyflow/react';

// Selection and measurement changes are editor state, not workflow edits.
export function workflowSnapshot(nodes: Node[], edges: Edge[]) {
  return JSON.stringify({
    nodes: nodes.map(node => {
      const copy = { ...node };
      delete copy.selected;
      delete copy.dragging;
      delete copy.measured;
      return copy;
    }),
    edges: edges.map(edge => {
      const copy = { ...edge };
      delete copy.selected;
      return copy;
    }),
  });
}
