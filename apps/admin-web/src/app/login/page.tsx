import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth/login-form";
import { authService } from "@/lib/auth/runtime";
import { COOKIE_NAME } from "@/lib/auth/service";

export default async function LoginPage() {
  const token = (await cookies()).get(COOKIE_NAME)?.value;
  if (token && await (await authService()).validate(token)) redirect("/admin/dashboard");
  return <LoginForm />;
}
