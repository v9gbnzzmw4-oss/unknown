import { useAuth } from "@/hooks/use-auth";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { KeyRound, ShieldCheck, Zap, Lock } from "lucide-react";

export default function LoginPage() {
  const { user, isLoading } = useAuth();
  const [, setLocation] = useLocation();

  if (!isLoading && user) {
    setLocation("/dashboard");
    return null;
  }

  const handleLogin = () => {
    window.location.href = "/api/auth/discord";
  };

  return (
    <div className="min-h-screen bg-background flex flex-col text-foreground overflow-hidden relative selection:bg-primary/30">
      {/* Background elements */}
      <div className="absolute top-[-20%] left-[-10%] w-[50%] h-[50%] bg-primary/10 blur-[120px] rounded-full pointer-events-none" />
      <div className="absolute bottom-[-20%] right-[-10%] w-[40%] h-[40%] bg-blue-500/10 blur-[120px] rounded-full pointer-events-none" />
      
      <div className="flex-1 flex flex-col lg:flex-row items-stretch max-w-7xl w-full mx-auto p-6 md:p-12 z-10">
        
        {/* Left column - Branding */}
        <div className="flex-1 flex flex-col justify-center max-w-2xl">
          <div className="flex items-center gap-3 text-primary mb-12">
            <KeyRound className="h-8 w-8" />
            <span className="font-bold text-2xl tracking-tight">KeyAuth</span>
          </div>

          <h1 className="text-5xl md:text-7xl font-bold tracking-tight mb-6">
            Industrial-grade <br />
            <span className="text-primary">script security.</span>
          </h1>
          
          <p className="text-xl text-muted-foreground mb-12 max-w-lg leading-relaxed">
            The authority in Roblox script authentication. Generate, track, and secure your keys with the dashboard built for professionals.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-8 mb-12">
            <div className="space-y-3">
              <ShieldCheck className="h-6 w-6 text-primary" />
              <h3 className="font-semibold text-lg">HWID Locking</h3>
              <p className="text-muted-foreground text-sm">Strict hardware binding ensures your keys cannot be shared.</p>
            </div>
            <div className="space-y-3">
              <Zap className="h-6 w-6 text-primary" />
              <h3 className="font-semibold text-lg">Instant Verification</h3>
              <p className="text-muted-foreground text-sm">Ultra-low latency authentication endpoints globally distributed.</p>
            </div>
          </div>
        </div>

        {/* Right column - Login Box */}
        <div className="flex-1 flex items-center justify-center lg:justify-end">
          <div className="w-full max-w-md bg-card/80 backdrop-blur-xl border border-border p-8 rounded-xl shadow-2xl relative overflow-hidden">
            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-primary to-blue-500" />
            
            <div className="text-center mb-8">
              <div className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 text-primary mb-6">
                <Lock className="h-8 w-8" />
              </div>
              <h2 className="text-2xl font-bold mb-2">Access Dashboard</h2>
              <p className="text-muted-foreground">Sign in with Discord to manage your scripts</p>
            </div>

            <Button 
              size="lg" 
              className="w-full h-14 text-lg font-medium bg-[#5865F2] hover:bg-[#4752C4] text-white border-0 transition-all"
              onClick={handleLogin}
              disabled={isLoading}
            >
              {isLoading ? "Loading..." : "Login with Discord"}
            </Button>
            
            <p className="text-center text-xs text-muted-foreground mt-6">
              By logging in, you agree to our Terms of Service and Privacy Policy.
            </p>
          </div>
        </div>

      </div>
    </div>
  );
}
