import { useState } from "react";
import { AppLayout } from "@/components/layout/app-layout";
import { 
  useListKeys, 
  useCreateKey, 
  useToggleKey, 
  useDeleteKey, 
  useResetKeyHwid,
  getListKeysQueryKey
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Plus, MoreVertical, RefreshCw, Trash2, Power, Search, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

export default function KeysPage() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [search, setSearch] = useState("");
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  const { data: keysData, isLoading } = useListKeys({ search, limit: 100 }, {
    query: { keepPreviousData: true }
  });

  const createKey = useCreateKey();
  const toggleKey = useToggleKey();
  const deleteKey = useDeleteKey();
  const resetHwid = useResetKeyHwid();

  const handleCreate = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    createKey.mutate({
      data: {
        note: formData.get("note") as string,
        count: Number(formData.get("count") || 1),
        expiresInDays: formData.get("days") ? Number(formData.get("days")) : null,
        maxUses: formData.get("maxUses") ? Number(formData.get("maxUses")) : null,
      }
    }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListKeysQueryKey() });
        setIsCreateOpen(false);
        toast({ title: "Keys generated successfully" });
      }
    });
  };

  const handleToggle = (id: number) => {
    toggleKey.mutate({ id }, {
      onSuccess: () => queryClient.invalidateQueries({ queryKey: getListKeysQueryKey() })
    });
  };

  const handleDelete = (id: number) => {
    if (!confirm("Delete this key permanently?")) return;
    deleteKey.mutate({ id }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListKeysQueryKey() });
        toast({ title: "Key deleted" });
      }
    });
  };

  const handleResetHwid = (id: number) => {
    if (!confirm("Reset HWID for this key?")) return;
    resetHwid.mutate({ id }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListKeysQueryKey() });
        toast({ title: "HWID reset successful" });
      }
    });
  };

  return (
    <AppLayout>
      <div className="space-y-6 flex flex-col h-full">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Keys</h1>
            <p className="text-muted-foreground mt-1">Manage, generate, and track license keys.</p>
          </div>

          <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="h-4 w-4 mr-2" /> Generate Keys
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[425px]">
              <DialogHeader>
                <DialogTitle>Generate New Keys</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleCreate} className="space-y-4 pt-4">
                <div className="space-y-2">
                  <Label htmlFor="count">Number of Keys</Label>
                  <Input id="count" name="count" type="number" min="1" max="100" defaultValue="1" required />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="note">Note (Optional)</Label>
                  <Input id="note" name="note" placeholder="Customer name or reference" />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="days">Expires in (Days)</Label>
                    <Input id="days" name="days" type="number" min="1" placeholder="Never" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="maxUses">Max Uses</Label>
                    <Input id="maxUses" name="maxUses" type="number" min="1" placeholder="Unlimited" />
                  </div>
                </div>
                <Button type="submit" className="w-full" disabled={createKey.isPending}>
                  {createKey.isPending ? "Generating..." : "Generate Keys"}
                </Button>
              </form>
            </DialogContent>
          </Dialog>
        </div>

        <div className="flex items-center gap-4">
          <div className="relative w-full max-w-sm">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search keys, notes, or users..."
              className="pl-9 bg-card"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        <div className="border border-border rounded-md bg-card flex-1 overflow-auto">
          {isLoading ? (
            <div className="flex items-center justify-center p-8">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[300px]">Key</TableHead>
                  <TableHead>Note</TableHead>
                  <TableHead>User</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Uses</TableHead>
                  <TableHead>Expires</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {keysData?.keys.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                      No keys found.
                    </TableCell>
                  </TableRow>
                ) : (
                  keysData?.keys.map((key) => (
                    <TableRow key={key.id} className="group">
                      <TableCell className="font-mono text-sm">{key.key}</TableCell>
                      <TableCell>{key.note || "-"}</TableCell>
                      <TableCell>{key.username || "-"}</TableCell>
                      <TableCell>
                        <Badge variant={key.active ? "default" : "secondary"} className={key.active ? "bg-primary text-primary-foreground" : ""}>
                          {key.active ? "Active" : "Inactive"}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {key.uses} {key.maxUses ? `/ ${key.maxUses}` : ""}
                      </TableCell>
                      <TableCell>
                        {key.expiresAt ? format(new Date(key.expiresAt), "MMM d, yyyy") : "Never"}
                      </TableCell>
                      <TableCell className="text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" className="h-8 w-8 p-0 opacity-0 group-hover:opacity-100 transition-opacity">
                              <span className="sr-only">Open menu</span>
                              <MoreVertical className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuLabel>Actions</DropdownMenuLabel>
                            <DropdownMenuItem onClick={() => navigator.clipboard.writeText(key.key)}>
                              Copy Key
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onClick={() => handleResetHwid(key.id)}>
                              <RefreshCw className="h-4 w-4 mr-2" /> Reset HWID
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => handleToggle(key.id)}>
                              <Power className="h-4 w-4 mr-2" /> {key.active ? "Disable" : "Enable"}
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem className="text-destructive" onClick={() => handleDelete(key.id)}>
                              <Trash2 className="h-4 w-4 mr-2" /> Delete
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          )}
        </div>
      </div>
    </AppLayout>
  );
}
