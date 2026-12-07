'use client'
import { Button } from '@/components/ui/button';
import { Agent } from '@/types/AgentType';
import { ChevronLeft, Code2, Play, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import React, { useEffect, useState } from 'react';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import CodeDialog from './CodeDialog';
import { useBrowserBackGuard } from '@/hooks/use-browser-back-guard';

type Props = {
  agentDetails: Agent | undefined;
  previewHeader?: boolean;
  hasUnsavedChanges?: boolean;
  hasUnappliedChanges?: boolean;
  isSaving?: boolean;
  onSave?: () => Promise<boolean>;
};

export default function Header({ agentDetails, previewHeader = false, hasUnsavedChanges = false, hasUnappliedChanges = false, isSaving = false, onSave }: Props) {
  const [isCodeDialogOpen, setIsCodeDialogOpen] = useState(false);
  const [destination, setDestination] = useState<string | null>(null);
  const router = useRouter();
  const navigatingRef = useBrowserBackGuard(hasUnsavedChanges || isSaving, isSaving);

  useEffect(() => {
    if (!hasUnsavedChanges && !isSaving) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [hasUnsavedChanges, isSaving]);

  const navigate = (href: string) => {
    if (isSaving) return;
    if (hasUnsavedChanges) setDestination(href);
    else { navigatingRef.current = true; router.push(href); }
  };
  const backUrl = previewHeader && agentDetails?.agentId ? `/agent/${agentDetails.agentId}` : '/dashboard';

  return (
    <>
      <div className="flex w-full flex-wrap items-center justify-between gap-2 p-3">
        <div className="flex min-w-0 items-center gap-2">
          <Button variant="ghost" size="icon" aria-label={previewHeader ? 'Back to editor' : 'Back to dashboard'} onClick={() => navigate(backUrl)} disabled={isSaving}><ChevronLeft className="h-6 w-6" /></Button>
          <h2 className="truncate text-xl">{agentDetails?.name}</h2>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="ghost" onClick={() => setIsCodeDialogOpen(true)}><Code2 className="mr-2 h-4 w-4" />Code</Button>
          {!previewHeader && <Button onClick={() => agentDetails?.agentId && navigate(`/agent/${agentDetails.agentId}/preview`)} disabled={!agentDetails?.agentId || isSaving}><Play className="mr-2 h-4 w-4" />Preview</Button>}
          {previewHeader && <Button variant="outline" onClick={() => navigate(backUrl)} disabled={isSaving}><X className="mr-2 h-4 w-4" />Close Preview</Button>}
          <Button>Publish</Button>
        </div>
      </div>
      <AlertDialog open={destination !== null} onOpenChange={open => { if (!open && !isSaving) setDestination(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Leave with unsaved changes?</AlertDialogTitle>
            <AlertDialogDescription>{hasUnappliedChanges ? 'Your node has unapplied edits. Stay and apply them before saving, or discard all unsaved changes.' : previewHeader ? 'Your draft message or in-progress response may be lost if you leave.' : 'Save your workflow before leaving, or discard your unsaved changes.'}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isSaving}>Stay</AlertDialogCancel>
            <AlertDialogAction disabled={isSaving} onClick={() => { if (destination) { navigatingRef.current = true; router.push(destination); } }}>Discard and leave</AlertDialogAction>
            {onSave && !hasUnappliedChanges && <Button disabled={isSaving} onClick={async () => { if (!destination) return; navigatingRef.current = true; if (await onSave()) { router.push(destination); setDestination(null); } else navigatingRef.current = false; }}>{isSaving ? 'Saving...' : 'Save and leave'}</Button>}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <CodeDialog isOpen={isCodeDialogOpen} onClose={() => setIsCodeDialogOpen(false)} agentId={agentDetails?.agentId || ''} />
    </>
  );
}
