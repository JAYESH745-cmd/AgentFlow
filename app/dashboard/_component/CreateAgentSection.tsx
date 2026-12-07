'use client';

import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import CreateAgentDialog from './CreateAgentDialog';

export default function CreateAgentSection() {
  return (
    <div className="space-y-3 flex flex-col justify-center items-center mt-20">
      <h2 className="font-bold text-2xl">Create AI Agent Workflow</h2>
      <p className="text-lg">Build an AI agent workflow with logic and tools</p>
      <CreateAgentDialog><Button size="lg"><Plus /> Create</Button></CreateAgentDialog>
    </div>
  );
}
