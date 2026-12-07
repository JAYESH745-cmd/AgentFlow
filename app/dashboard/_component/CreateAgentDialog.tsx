'use client'

import React, { useContext, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@clerk/nextjs';
import { useMutation, useQuery } from 'convex/react';
import { v4 as uuidv4 } from 'uuid';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/convex/_generated/api';
import { UserDetails } from '@/context/UserData';
import type { AgentTemplate } from '@/lib/agent-templates';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { useBrowserBackGuard } from '@/hooks/use-browser-back-guard';

export default function CreateAgentDialog({ template, children }: { template?: AgentTemplate; children: React.ReactElement }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(template?.name ?? '');
  const [loading, setLoading] = useState(false);
  const { userDetails } = useContext(UserDetails);
  const { has } = useAuth();
  const hasPremiumAccess = Boolean(has?.({ plan: 'unlimited_plan' }));
  const agents = useQuery(api.agent.GetUserAgents, userDetails?._id ? { userId: userDetails._id } : 'skip');
  const createAgent = useMutation(api.agent.createAgent);
  const navigatingRef = useBrowserBackGuard(open && (loading || name !== (template?.name ?? '')), loading);

  useEffect(() => {
    if (!open || (!loading && name === (template?.name ?? ''))) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [open, loading, name, template?.name]);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && loading) return;
    if (!nextOpen && open && name !== (template?.name ?? '') && !window.confirm('Discard the agent name you entered?')) return;
    if (nextOpen) {
      if (!userDetails?._id) {
        toast.error('Your account is not ready. Check your Clerk and Convex connection.');
        return;
      }
      if (agents === undefined) {
        toast.error('Your agents are still loading. Please try again in a moment.');
        return;
      }
      if (!hasPremiumAccess && agents.length >= 2) {
        toast.error('Free plan limit reached (2 agents). Upgrade to create more.');
        return;
      }
      setName(template?.name ?? '');
    }
    setOpen(nextOpen);
  };

  const handleCreate = async () => {
    if (loading || !userDetails?._id || agents === undefined) return;
    if (!hasPremiumAccess && agents.length >= 2) {
      toast.error('Free plan limit reached (2 agents). Upgrade to create more.');
      return;
    }
    setLoading(true);
    const agentId = uuidv4();
    try {
      await createAgent({ agentId, name: name.trim() || template?.name || 'New Agent', userId: userDetails._id, ...(template ? { templateId: template.id } : {}) });
      setOpen(false);
      toast.success(template ? 'Template added to your agents!' : 'Agent created successfully!');
      navigatingRef.current = true;
      router.push(`/agent/${agentId}`);
    } catch (error) {
      console.error('Error creating agent:', error);
      toast.error('Failed to create agent. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{template ? `Use ${template.name}` : 'Create an agent'}</DialogTitle>
          <DialogDescription>{template ? 'Create an editable copy of this workflow. You can test it after loading the agent in Preview.' : 'Give your new workflow a name.'}</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor={`agent-name-${template?.id ?? 'blank'}`}>Agent name</Label>
          <Input id={`agent-name-${template?.id ?? 'blank'}`} value={name} maxLength={100} placeholder="New Agent" onChange={event => setName(event.target.value)} />
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => handleOpenChange(false)} disabled={loading}>Cancel</Button>
          <Button onClick={handleCreate} disabled={loading}>{loading && <Loader2 className="animate-spin" />}Create agent</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
