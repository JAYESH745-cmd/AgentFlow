"use client"
import React, { useState, useEffect } from 'react'
import { useUser } from '@clerk/nextjs';
import  {api }from '../convex/_generated/api';
import { useConvexAuth, useMutation } from 'convex/react';
import { UserDetails } from '@/context/UserData';
import { WorkflowContext, type WorkflowNode } from '@/context/WorkflowContext';
import { ReactFlowProvider, type Edge } from '@xyflow/react';
import type { Doc } from '@/convex/_generated/dataModel';
import { toast } from 'sonner';

function Provider({
    children,
}: Readonly<{
  children: React.ReactNode;
}>) {

    const { user } = useUser();
    const { isAuthenticated, isLoading } = useConvexAuth();
    const createUser = useMutation(api.user.CreateNewUser)
  const [userDetails, setUserDetails] = useState<Doc<'UserTable'> | null>(null);
  const [selectedNode, setSelectedNode] = useState<WorkflowNode>();
  const [addedNode,setAddedNode] = useState<WorkflowNode[]>(
    [{
      id:'start',
      position:{x:0,y:0},
      data:{label:'Start'},
      type:'StartNodes'
    }]
  )
  const [nodeEdges,setNodeEdges] = useState<Edge[]>([])

  useEffect(() => {
    const CreateAndGetUser = async () => {
      if (isLoading) return;
      if (!user || !isAuthenticated) {
        setUserDetails(null);
        return;
      }

      try {
        const result = await createUser({
          name: user.fullName ?? '',
          email: user.primaryEmailAddress?.emailAddress ?? '',
        });
        setUserDetails(result);
      } catch (e) {
        setUserDetails(null);
        console.error('Error creating or fetching user:', e);
        toast.error('Could not initialize your account. Check the Clerk and Convex authentication setup.');
      }
    };

    CreateAndGetUser();
  }, [user, createUser, isAuthenticated, isLoading]);

//   console.log("User Details in Provider:", userDetails);
  return (
    <UserDetails.Provider value={{ userDetails, setUserDetails }}>
      <ReactFlowProvider>
        <WorkflowContext.Provider value={{addedNode,setAddedNode,nodeEdges,setNodeEdges ,selectedNode,setSelectedNode}}>
          <div>{children}</div>
        </WorkflowContext.Provider>
      </ReactFlowProvider>
    </UserDetails.Provider>
  )
}

export default Provider
