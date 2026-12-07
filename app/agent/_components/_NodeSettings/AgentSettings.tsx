import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import React from "react";
import { Label } from "@/components/ui/label";
import { FileJson } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import type { SettingProps } from '@/context/WorkflowContext';


const AgentSettings = ({ selectedNode, updatedFormData }: SettingProps) => {
    const defaults = {
    name: "",
    instruction: "",
    includeChatHistory: true,
    model: "",
    outputFormat: "Text",
    jsonSchema: "",
  };
  const [formData, setFormData] = React.useState<typeof defaults>({
    ...defaults,
    ...selectedNode?.data?.settings,
  });


  const handelChange = (key:string ,value:string | boolean)=>{
    setFormData((prev) => ({ ...prev, [key]: value }));
  }

  const onSave = () => {
    updatedFormData({ ...formData, model: 'groq' })
    toast.success("Node updated. Click Save Workflow to save your changes.")
  };

  return (
    <div>
      <h2 className="text-lg font-semibold mb-4">Agent Settings</h2>
      <p className="text-grey-500 mt-1">
        Edit the instructions sent to the AI model.
      </p>
      <div className="mt-3 space-y-1">
        <Label>Name</Label>
        <Input placeholder="Agent Name" value={formData?.name || ""} onChange={event=>handelChange("name", event.target.value)}></Input>
      </div>
      <div className="mt-3 space-y-1">
        <Label>Instruction</Label>
        <Textarea placeholder="Agent Instruction" value={formData?.instruction || ""} onChange={event=>handelChange("instruction", event.target.value)}></Textarea>
        <h2 className="text-sm p-1 flex gap-2 items-center">
          Add Context
          <FileJson className="h-3 w-3" />
        </h2>
      </div>
      <div className="mt-3 space-y-1 flex items-center justify-between">
        <Label>Include Chat History</Label>
        <Switch checked={formData?.includeChatHistory}
        onCheckedChange={(checked) => handelChange("includeChatHistory", checked)}/>
      </div>
      <div className="mt-3 flex items-center justify-between">
        <Label>Model</Label>
        <span className="text-sm text-gray-600">Groq (configured on server)</span>
      </div>
      <div className="mt-3 space-y-1">
        <Label>Output Format</Label>
        <Tabs value={formData?.outputFormat || "Text"} className="w-[400px]" onValueChange={(value)=> handelChange('outputFormat', value)}>
          <TabsList >
            <TabsTrigger value="Text">Text</TabsTrigger>
            <TabsTrigger value="Json">Json</TabsTrigger>
          </TabsList>
          <TabsContent value="Text">
            <h2 className="text-sm text-gray-500 mt-1">
              Output will be text
            </h2>
          </TabsContent>
          <TabsContent value="Json">
            <Label className="text-sm text-gray-600">Json Schema</Label>
            <Textarea placeholder="Define your json schema here" 
            value={formData?.jsonSchema || ""}
            onChange={event=>handelChange("jsonSchema", event.target.value)}
            className="max-w-[300px] mt-1"></Textarea>
          </TabsContent>
        </Tabs>
      </div>
      <Button className="mt-4 w-full" onClick={onSave}>Apply Node Settings</Button>
      <p className="mt-2 text-xs text-gray-500">Then click Save Workflow at the top to keep your changes.</p>
    </div>
  );
};

export default AgentSettings;
