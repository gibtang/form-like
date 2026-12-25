import { hydrateIsland } from "./hydration-shared";
import { AuthShell } from "@/app/(auth)/auth-shell";
import { LoginForm } from "@/app/(auth)/login/login-form";
import { SignupForm } from "@/app/(auth)/signup/signup-form";

type AuthArgs = { page: "login" | "signup"; next: string | null };

function AuthIsland(args: AuthArgs) {
  return (
    <AuthShell backHref="/" backLabel="← Back to Form-like">
      {args.page === "login" ? <LoginForm next={args.next} /> : <SignupForm next={args.next} />}
    </AuthShell>
  );
}

hydrateIsland("auth", (raw) => <AuthIsland {...(raw as AuthArgs)} />);
