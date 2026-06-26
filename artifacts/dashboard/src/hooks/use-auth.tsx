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
  user: User | undefined;
  isLoading: boolean;
  isError: boolean;
};

const AuthContext = createContext<AuthContextType>({
  user: undefined,
  isLoading: true,
  isError: false,
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { data: user, isLoading, isError } = useGetMe({
    query: {
      retry: (failureCount, error: any) => {
        if (error?.status === 401 || error?.status === 403) return false;
        return failureCount < 2;
      },
      staleTime: 5 * 60 * 1000,
      refetchOnWindowFocus: true,
    }
  });

  return (
    <AuthContext.Provider value={{ user: user as User | undefined, isLoading, isError }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
