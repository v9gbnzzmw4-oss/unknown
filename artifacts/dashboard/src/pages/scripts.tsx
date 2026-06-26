import { useState } from "react";
import { AppLayout } from "@/components/layout/app-layout";
import { 
  useListScripts, 
  useCreateScript, 
  useUpdateScript, 
  useDeleteScript,
  getListScriptsQueryKey
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { Plus, Power, Copy, Trash2, Edit2, Loader2, Code2 } from "lucide-react";

export default function ScriptsPage() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  const { data: scripts, isLoading } = useListScripts();
  
  const createScript = useCreateScript();
  const updateScript = useUpdateScript();
  const deleteScript = useDeleteScript();

  const handleCreate = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    createScript.mutate({
      data: {
        name: formData.get("name") as string,
        slug: formData.get("slug") as string,
        description: formData.get("description") as string,
        loaderCode: formData.get("loaderCode") as string,
        version: formData.get("version") as string,
      }
    }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListScriptsQueryKey() });
        setIsCreateOpen(false);
        toast({ title: "Script created successfully" });
      }
    });
  };

  const handleToggle = (id: number, active: boolean) => {
    updateScript.mutate({
      id,
      data: { active: !active }
    }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListScriptsQueryKey() });
      }
    });
  };

  const handleDelete = (id: number) => {
    if (!confirm("Are you sure? This will break authentication for all users of this script.")) return;
    deleteScript.mutate({ id }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListScriptsQueryKey() });
        toast({ title: "Script deleted" });
      }
    });
  };

  const copyLoader = (code: string) => {
    navigator.clipboard.writeText(code);
    toast({ title: "Loader code copied to clipboard" });
  };

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Scripts</h1>
            <p className="text-muted-foreground mt-1">Manage loaders, versions, and scripts.</p>
          </div>

          <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="h-4 w-4 mr-2" /> New Script
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[600px]">
              <DialogHeader>
                <DialogTitle>Create New Script</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleCreate} className="space-y-4 pt-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="name">Name</Label>
                    <Input id="name" name="name" placeholder="e.g. AimBot Pro" required />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="slug">Slug Identifier</Label>
                    <Input id="slug" name="slug" placeholder="aimbot-pro" required />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="version">Version</Label>
                    <Input id="version" name="version" defaultValue="1.0.0" />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="description">Description</Label>
                  <Input id="description" name="description" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="loaderCode">Loader Source (Luau)</Label>
                  <Textarea 
                    id="loaderCode" 
                    name="loaderCode" 
                    className="font-mono h-32" 
                    placeholder="loadstring(game:HttpGet('...'))()"
                    required 
                  />
                </div>
                <Button type="submit" className="w-full" disabled={createScript.isPending}>
                  {createScript.isPending ? "Creating..." : "Create Script"}
                </Button>
              </form>
            </DialogContent>
          </Dialog>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center p-12">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
            {scripts?.map((script) => (
              <Card key={script.id} className="bg-card flex flex-col border-border relative overflow-hidden group">
                <div className={`absolute top-0 left-0 w-1 h-full ${script.active ? 'bg-primary' : 'bg-muted'}`} />
                <CardHeader className="pb-3">
                  <div className="flex justify-between items-start">
                    <div>
                      <CardTitle className="text-xl">{script.name}</CardTitle>
                      <CardDescription className="font-mono mt-1 text-xs">{script.slug}</CardDescription>
                    </div>
                    <Badge variant={script.active ? "default" : "secondary"} className={script.active ? "bg-primary text-primary-foreground" : ""}>
                      v{script.version}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="flex-1 pb-4">
                  <p className="text-sm text-muted-foreground line-clamp-2 mb-4">
                    {script.description || "No description provided."}
                  </p>
                  <div className="flex items-center gap-4 text-sm font-medium">
                    <div className="flex flex-col">
                      <span className="text-muted-foreground text-xs">Total Keys</span>
                      <span>{script.keyCount}</span>
                    </div>
                    <div className="flex flex-col">
                      <span className="text-muted-foreground text-xs">Last Updated</span>
                      <span>{format(new Date(script.updatedAt), "MMM d")}</span>
                    </div>
                  </div>
                </CardContent>
                <CardFooter className="pt-0 flex gap-2">
                  <Button variant="secondary" className="flex-1 text-xs" onClick={() => copyLoader(script.loaderCode)}>
                    <Copy className="h-3 w-3 mr-2" /> Loader
                  </Button>
                  <Button variant="outline" size="icon" onClick={() => handleToggle(script.id, script.active)}>
                    <Power className={`h-4 w-4 ${script.active ? 'text-green-500' : 'text-muted-foreground'}`} />
                  </Button>
                  <Button variant="outline" size="icon" className="text-destructive hover:bg-destructive hover:text-destructive-foreground border-destructive/20" onClick={() => handleDelete(script.id)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </CardFooter>
              </Card>
            ))}
            {scripts?.length === 0 && (
              <div className="col-span-full flex flex-col items-center justify-center p-12 border border-dashed border-border rounded-lg text-muted-foreground">
                <Code2 className="h-12 w-12 mb-4 text-muted" />
                <p>No scripts found. Create your first script loader.</p>
              </div>
            )}
          </div>
        )}
      </div>
    </AppLayout>
  );
}
