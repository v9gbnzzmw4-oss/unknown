import { AppLayout } from "@/components/layout/app-layout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Copy, Save, Bot } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

export default function SettingsPage() {
  const { toast } = useToast();

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    toast({ title: "Settings saved successfully" });
  };

  const copyWebhook = () => {
    navigator.clipboard.writeText("https://api.keyauth.com/v1/webhook/discord");
    toast({ title: "Webhook URL copied" });
  };

  return (
    <AppLayout>
      <div className="space-y-6 max-w-4xl">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Settings</h1>
          <p className="text-muted-foreground mt-1">Configure workspace and integration preferences.</p>
        </div>

        <div className="grid gap-6">
          <Card className="bg-card">
            <CardHeader>
              <CardTitle>Discord Bot Integration</CardTitle>
              <CardDescription>Configure your custom Discord bot to allow users to redeem and reset HWIDs automatically.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSave} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="botToken">Bot Token</Label>
                  <Input id="botToken" type="password" placeholder="MTE..." defaultValue="dummy_token_for_display" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="guildId">Primary Server (Guild ID)</Label>
                  <Input id="guildId" placeholder="123456789012345678" />
                </div>
                <div className="space-y-2">
                  <Label>Interaction Webhook URL</Label>
                  <div className="flex gap-2">
                    <Input readOnly value="https://api.keyauth.com/v1/webhook/discord" className="bg-muted font-mono text-sm" />
                    <Button type="button" variant="secondary" onClick={copyWebhook}>
                      <Copy className="h-4 w-4" />
                    </Button>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">Paste this into your Discord Developer Portal.</p>
                </div>
                <Button type="submit">
                  <Save className="h-4 w-4 mr-2" /> Save Integration
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="bg-card">
            <CardHeader>
              <CardTitle>Global Loader Template</CardTitle>
              <CardDescription>Default Lua boilerplate prepended to all your scripts.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <Textarea 
                  className="font-mono h-48 bg-muted text-xs" 
                  defaultValue={`-- KeyAuth Global Initializer\ngetgenv().KeyAuth = {\n  Endpoint = "https://api.keyauth.com/v1",\n  WorkspaceId = "wk_1337"\n}\n\n-- Wait for game load\nrepeat task.wait() until game:IsLoaded()\n\nprint("[KeyAuth] Initialized")`}
                />
                <Button variant="secondary">
                  <Save className="h-4 w-4 mr-2" /> Update Template
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </AppLayout>
  );
}
