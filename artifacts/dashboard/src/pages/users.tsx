import { useState } from "react";
import { AppLayout } from "@/components/layout/app-layout";
import { 
  useListUsers, 
  useUpdateUser, 
  useBanUser,
  getListUsersQueryKey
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
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Search, Loader2, ShieldBan, Shield } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

export default function UsersPage() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [search, setSearch] = useState("");

  const { data: usersData, isLoading } = useListUsers({ search, limit: 100 }, {
    query: { keepPreviousData: true }
  });

  const updateUser = useUpdateUser();
  const banUser = useBanUser();

  const handleRoleChange = (id: number, role: 'admin' | 'user') => {
    updateUser.mutate({
      id,
      data: { role }
    }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListUsersQueryKey() });
        toast({ title: "User role updated" });
      }
    });
  };

  const handleBanToggle = (id: number, currentlyBanned: boolean) => {
    banUser.mutate({ id }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListUsersQueryKey() });
        toast({ title: currentlyBanned ? "User unbanned" : "User banned", variant: currentlyBanned ? "default" : "destructive" });
      }
    });
  };

  return (
    <AppLayout>
      <div className="space-y-6 flex flex-col h-full">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Users</h1>
          <p className="text-muted-foreground mt-1">Manage Discord users and access permissions.</p>
        </div>

        <div className="relative w-full max-w-sm">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search users..."
            className="pl-9 bg-card"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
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
                  <TableHead>User</TableHead>
                  <TableHead>Discord ID</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Joined</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {usersData?.users.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                      No users found.
                    </TableCell>
                  </TableRow>
                ) : (
                  usersData?.users.map((user) => (
                    <TableRow key={user.id}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <Avatar className="h-8 w-8">
                            {user.avatar ? (
                              <AvatarImage src={`https://cdn.discordapp.com/avatars/${user.discordId}/${user.avatar}.png`} />
                            ) : null}
                            <AvatarFallback>{user.username.substring(0, 2).toUpperCase()}</AvatarFallback>
                          </Avatar>
                          <span className="font-medium">{user.username}</span>
                        </div>
                      </TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">{user.discordId}</TableCell>
                      <TableCell>
                        <Select 
                          disabled={user.role === 'owner'} 
                          defaultValue={user.role}
                          onValueChange={(val: 'admin' | 'user') => handleRoleChange(user.id, val)}
                        >
                          <SelectTrigger className="w-[120px] h-8">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="user">User</SelectItem>
                            <SelectItem value="admin">Admin</SelectItem>
                            {user.role === 'owner' && <SelectItem value="owner" disabled>Owner</SelectItem>}
                          </SelectContent>
                        </Select>
                      </TableCell>
                      <TableCell>
                        <Badge variant={user.banned ? "destructive" : "secondary"} className={!user.banned && user.role !== 'owner' ? "bg-emerald-500/10 text-emerald-500 hover:bg-emerald-500/20" : ""}>
                          {user.banned ? "Banned" : "Active"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground text-sm">
                        {format(new Date(user.createdAt), "MMM d, yyyy")}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button 
                          variant="ghost" 
                          size="sm" 
                          disabled={user.role === 'owner'}
                          onClick={() => handleBanToggle(user.id, user.banned)}
                          className={user.banned ? "text-emerald-500" : "text-destructive"}
                        >
                          {user.banned ? (
                            <><Shield className="h-4 w-4 mr-2" /> Unban</>
                          ) : (
                            <><ShieldBan className="h-4 w-4 mr-2" /> Ban</>
                          )}
                        </Button>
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
