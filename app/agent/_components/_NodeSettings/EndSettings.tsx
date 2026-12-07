import React, { useState } from 'react'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Button } from '@/components/ui/button'
import { toast } from 'sonner'
import type { SettingProps } from '@/context/WorkflowContext';

const EndSettings = ({ selectedNode, updatedFormData }: SettingProps) => {
  const [formData, setFormData] = useState<{ schema: string }>({
    schema: '',
    ...selectedNode?.data?.settings,
  });

  const handleChange = (value: string) => {
    setFormData({ schema: value });
  };

  const onSave = () => {
    if (updatedFormData) {
      updatedFormData(formData);
      toast.success("Node updated. Click Save Workflow to save your changes.");
    }
  };

  return (
    <div>
      <h2 className="text-lg font-semibold mb-2">End</h2>
      <p className="text-gray-500 text-sm mb-4">
        Choose the workflow output
      </p>
      
      <div className="space-y-2">
        <Label>Output</Label>
        <Textarea 
          placeholder="{name:string}"
          value={formData?.schema || ''}
          onChange={(e) => handleChange(e.target.value)}
          className="min-h-[80px] font-mono text-sm"
        />
      </div>

      <Button 
        className="w-full mt-4" 
        onClick={onSave}
      >
        Save
      </Button>
    </div>
  )
}

export default EndSettings
