import { createContext, useContext } from "react";
import { useGetMe } from "@workspace/api-client-react";

type User = {
  id: number;
  discordId: string;
  username: string;
  avatar: string | null;
  role: string;
  banned: boolean;
  createdAt: string;
};

type AuthContextType = {
  user: User | null;
  isLoading: boolean;
  isError: boolean;
};

const AuthContext = createContext<AuthContextType>({
  user: null,
  isLoading: true,
  isError: false,
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { data: user, isLoading, isError } = useGetMe({
    query: {
      retry: false,
      staleTime: 5 * 60 * 1000,
      refetchOnWindowFocus: true,
      refetchOnMount: true,
    },
  });

  return (
    <AuthContext.Provider value={{ user: (user as User) ?? null, isLoading, isError }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
