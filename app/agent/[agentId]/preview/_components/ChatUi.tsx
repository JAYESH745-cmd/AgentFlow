// app/agent/[agentId]/preview/_components/ChatUi.tsx
'use client'
import React, { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Loader2, Send, Trash2, RotateCw } from 'lucide-react';
import axios from 'axios';
import { useConvex, useMutation, useQuery } from 'convex/react';
import { api } from '@/convex/_generated/api';
import { makeFunctionReference } from 'convex/server';
import type { Id } from '@/convex/_generated/dataModel';
import { Agent } from '@/types/AgentType';
import { toast } from 'sonner';


type Props = {
  agentDetails: Agent | undefined;
  onReloadAgent: () => Promise<void>; 
  isReloading?: boolean; 
  onUnsavedChange: (dirty: boolean) => void;
}

type ActiveRun = { id: Id<'WorkflowRun'>; status: 'running' | 'waiting'; prompt?: string; updatedAt: number } | null;
const getActiveRun = makeFunctionReference<'query', { agentId: string }, ActiveRun>('workflowRuns:getActive');
const cancelRun = makeFunctionReference<'mutation', { runId: Id<'WorkflowRun'> }, null>('workflowRuns:cancel');


function ChatUi({ agentDetails, onReloadAgent, isReloading = false, onUnsavedChange }: Props) {
  const [messages, setMessages] = useState<Array<{role: string, content: string, timestamp: number}>>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [chatError, setChatError] = useState('');
  const [retryAt, setRetryAt] = useState<number | null>(null);
  
  const convex = useConvex();
  const saveMessage = useMutation(api.agent.SaveMessage);
  const clearMessages = useMutation(api.agent.ClearMessages);
  const cancelWorkflow = useMutation(cancelRun);
  const usesWorkflowRunner = Boolean(agentDetails?.node?.some(node => node.type === 'WhileNode' || node.type === 'ApprovalNode'));
  const activeRun = useQuery(getActiveRun, usesWorkflowRunner && agentDetails?.agentId ? { agentId: agentDetails.agentId } : 'skip');

  useEffect(() => {
    onUnsavedChange(Boolean(input.trim()) || loading);
  }, [input, loading, onUnsavedChange]);

  useEffect(() => {
    if (retryAt === null) return;
    const timer = window.setTimeout(() => setRetryAt(null), Math.max(0, retryAt - Date.now()));
    return () => window.clearTimeout(timer);
  }, [retryAt]);


  
  useEffect(() => {
    const agentId = agentDetails?.agentId;
    if (!agentId) return;
    let cancelled = false;
    convex.query(api.agent.GetMessages, { agentId })
      .then(history => { if (!cancelled) setMessages(history || []); })
      .catch(() => { if (!cancelled) toast.error('Failed to load chat history'); });
    return () => { cancelled = true; };
  }, [agentDetails?.agentId, convex]);


  const sendMessage = async () => {
    if (!input.trim() || loading || retryAt !== null || (usesWorkflowRunner && (activeRun === undefined || activeRun !== null))) return;


    if (!agentDetails?.agentToolConfig) {
      toast.error('Please reload the agent first!');
      return;
    }


    const userMessage = input.trim();
    setChatError('');
    setInput('');


    const userMsg = {
      role: 'user',
      content: userMessage,
      timestamp: Date.now()
    };
    setMessages(prev => [...prev, userMsg]);
    setLoading(true);


    try {
      
      const response = await axios.post('/api/chat', {
        message: userMessage,
        agentId: agentDetails.agentId,
        conversationHistory: messages.slice(-10)
      });


      const assistantMsg = {
        role: 'assistant',
        content: response.data.response,
        timestamp: response.data.timestamp
      };


      setMessages(prev => [...prev, assistantMsg]);


      try {
        await saveMessage({ agentId: agentDetails.agentId, role: 'user', content: userMessage, timestamp: userMsg.timestamp });
        await saveMessage({ agentId: agentDetails.agentId, role: 'assistant', content: response.data.response, timestamp: response.data.timestamp });
      } catch {
        toast.error('The response arrived, but chat history could not be saved.');
      }


    } catch (error: unknown) {
      setMessages(prev => prev.filter(message => message !== userMsg));
      setInput(userMessage);
      const message = axios.isAxiosError(error) && typeof error.response?.data?.error === 'string'
        ? error.response.data.error : 'Could not send the message. Please try again.';
      setChatError(message);
      if (axios.isAxiosError(error) && error.response?.status === 429) {
        const seconds = Number(error.response.data?.retryAfter ?? error.response.headers?.['retry-after']);
        if (Number.isFinite(seconds) && seconds > 0) {
          setRetryAt(Date.now() + Math.min(seconds, 2_147_000) * 1000);
        }
      }
    } finally {
      setLoading(false);
    }
  };


  const handleClearChat = async () => {
    if (!agentDetails?.agentId) return;
    if (!window.confirm('Clear all chat history for this agent? This cannot be undone.')) return;
    
    try {
      await clearMessages({ agentId: agentDetails.agentId });
      setMessages([]);
      toast.success('Chat history cleared!');
    } catch {
      toast.error('Failed to clear chat');
    }
  };

  const handleApproval = async (decision: 'approve' | 'reject') => {
    if (!agentDetails?.agentId || !activeRun || activeRun.status !== 'waiting' || loading) return;
    setLoading(true);
    setChatError('');
    try {
      const response = await axios.post('/api/workflow-approval', { agentId: agentDetails.agentId, runId: activeRun.id, decision });
      const assistant = { role: 'assistant', content: response.data.response as string, timestamp: response.data.timestamp as number };
      setMessages(prev => [...prev, assistant]);
      try { await saveMessage({ agentId: agentDetails.agentId, ...assistant }); }
      catch { toast.error('The workflow continued, but chat history could not be saved.'); }
    } catch (error) {
      const message = axios.isAxiosError(error) && typeof error.response?.data?.error === 'string' ? error.response.data.error : 'Could not continue the workflow. Check its status before retrying.';
      setChatError(message);
    } finally { setLoading(false); }
  };

  const handleCancelRun = async () => {
    if (!activeRun || !window.confirm('Cancel this workflow? Earlier API requests may already have been made.')) return;
    try { await cancelWorkflow({ runId: activeRun.id }); toast.success('Workflow cancelled.'); }
    catch { toast.error('The workflow is still running. A stuck run can be cancelled after 10 minutes.'); }
  };


  return (
    <>
   
      <div className='p-3 border-b bg-white flex items-center justify-between'>
        <div className='flex items-center gap-2'>
          {agentDetails?.agentToolConfig ? (
            <span className='text-xs text-green-600 bg-green-50 px-2 py-1 rounded-full font-medium'>
              ● Ready
            </span>
          ) : (
            <span className='text-xs text-amber-600 bg-amber-50 px-2 py-1 rounded-full font-medium'>
              ● Not Loaded
            </span>
          )}
        </div>
        <Button 
          variant="ghost" 
          size="sm" 
          onClick={onReloadAgent}
          disabled={isReloading || Boolean(activeRun)}
          className='h-8 text-xs'
        >
          <RotateCw className={`h-3.5 w-3.5 mr-1.5 ${isReloading ? 'animate-spin' : ''}`} />
          {isReloading ? 'Loading...' : 'Reload'}
        </Button>
      </div>

    
      <div className='min-w-0 flex-1 p-4 overflow-y-auto space-y-3'>
        {messages.length === 0 ? (
          <div className='text-center mt-10'>
            <div className='w-12 h-12 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-3'>
              <Send className='w-6 h-6 text-blue-600' />
            </div>
            <p className='text-gray-500 text-sm'>Send a message to start testing</p>
            {!agentDetails?.agentToolConfig && (
              <p className='text-amber-500 text-sm mt-2'>⚠️ Please reload the agent first</p>
            )}
          </div>
        ) : (
          messages.map((msg, idx) => (
            <div 
              key={idx} 
              className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div 
                className={`min-w-0 max-w-[80%] rounded-lg px-4 py-2 ${
                  msg.role === 'user' 
                    ? 'bg-blue-600 text-white' 
                    : 'bg-gray-100 text-gray-800'
                }`}
              >
                <p className='text-sm whitespace-pre-wrap [overflow-wrap:anywhere]'>{msg.content}</p>
                <p className='text-xs opacity-70 mt-1'>
                  {new Date(msg.timestamp).toLocaleTimeString()}
                </p>
              </div>
            </div>
          ))
        )}
        
        {loading && (
          <div className='flex justify-start'>
            <div className='bg-gray-100 rounded-lg px-4 py-2'>
              <div className='flex gap-1 items-center'>
                <Loader2 className='w-4 h-4 animate-spin' />
                <span className='text-sm text-gray-600'>Thinking...</span>
              </div>
            </div>
          </div>
        )}
      </div>


      <div className='p-4 border-t bg-gray-50'>
        {activeRun && (
          <div className="mb-3 space-y-3 rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm" role="status">
            <p className="font-medium">{activeRun.status === 'waiting' ? 'Approval required' : 'Workflow running'}</p>
            {activeRun.status === 'waiting' && <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{activeRun.prompt}</p>}
            {activeRun.status === 'waiting' && <div className="flex flex-wrap gap-2"><Button size="sm" onClick={() => handleApproval('approve')} disabled={loading}>Approve</Button><Button size="sm" variant="outline" onClick={() => handleApproval('reject')} disabled={loading}>Reject</Button><Button size="sm" variant="ghost" onClick={handleCancelRun} disabled={loading}>Cancel run</Button></div>}
            {activeRun.status === 'running' && <p className="text-xs">Please wait. If a run becomes stuck, it can be cancelled after 10 minutes; check external services before starting again.</p>}
            {activeRun.status === 'running' && <Button size="sm" variant="outline" onClick={handleCancelRun} disabled={loading}>Cancel stuck run</Button>}
          </div>
        )}
        {chatError && (
          <div role="alert" className="mb-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 [overflow-wrap:anywhere]">
            <p>{chatError}</p>
            {retryAt !== null && <p className="mt-1">You can try again after {new Date(retryAt).toLocaleString()}.</p>}
            <p className="mt-1">Your message is still in the box below.</p>
          </div>
        )}
        {messages.length > 0 && (
          <Button 
            variant="ghost" 
            size="sm" 
            onClick={handleClearChat}
            disabled={loading}
            className='mb-2 w-full text-gray-600'
          >
            <Trash2 className='h-4 w-4 mr-2' />
            Clear Chat History
          </Button>
        )}
        <div className='flex gap-2'>
          <input 
            type="text" 
            placeholder={agentDetails?.agentToolConfig ? "Type a message..." : "Reload agent first..."}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyPress={(e) => e.key === 'Enter' && !e.shiftKey && sendMessage()}
            className='min-w-0 flex-1 px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white disabled:bg-gray-100 disabled:cursor-not-allowed'
            disabled={loading || !agentDetails?.agentToolConfig}
          />
          <Button 
            onClick={sendMessage}
            disabled={!input.trim() || loading || retryAt !== null || !agentDetails?.agentToolConfig || (usesWorkflowRunner && (activeRun === undefined || activeRun !== null))}
            size="icon"
          >
            {loading ? <Loader2 className='h-4 w-4 animate-spin' /> : <Send className='h-4 w-4' />}
          </Button>
        </div>
      </div>
    </>
  );
}


export default ChatUi;
