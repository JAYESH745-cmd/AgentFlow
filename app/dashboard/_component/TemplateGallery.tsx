'use client';

import { ArrowRight, FileText, Lightbulb, Mail, MessageCircle } from 'lucide-react';
import { agentTemplates } from '@/lib/agent-templates';
import { Button } from '@/components/ui/button';
import CreateAgentDialog from './CreateAgentDialog';

const icons = { support: MessageCircle, email: Mail, summarizer: FileText, brainstorm: Lightbulb };

export default function TemplateGallery() {
  return (
    <div className="mt-5 space-y-5">
      <div>
        <h2 className="text-lg font-semibold">Start with a template</h2>
        <p className="text-sm text-muted-foreground">Prebuilt workflows you can customize.</p>
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {agentTemplates.map(template => {
          const Icon = icons[template.id];
          return (
            <div key={template.id} className="flex h-full flex-col rounded-2xl border bg-white p-5 shadow-sm">
              <div className="mb-4 flex items-center justify-between gap-2">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-700"><Icon className="h-5 w-5" /></span>
                <span className="text-xs font-medium text-muted-foreground">{template.category}</span>
              </div>
              <h3 className="font-semibold">{template.name}</h3>
              <p className="mt-2 flex-1 text-sm text-muted-foreground">{template.description}</p>
              <CreateAgentDialog template={template}>
                <Button variant="outline" className="mt-5 w-full">Use template <ArrowRight className="h-4 w-4" /></Button>
              </CreateAgentDialog>
            </div>
          );
        })}
      </div>
    </div>
  );
}
