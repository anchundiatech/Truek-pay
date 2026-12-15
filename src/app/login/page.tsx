import type { Metadata } from "next";
import { AuthScreen } from "@/components/acceso";

export const metadata: Metadata = { title: "Log in" };

export default function Login() {
  return <AuthScreen modo="login" />;
}
