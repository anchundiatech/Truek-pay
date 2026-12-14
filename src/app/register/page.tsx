import type { Metadata } from "next";
import { AuthScreen } from "@/components/acceso";

export const metadata: Metadata = { title: "Crear cuenta" };

export default function RegisterPage() {
  return <AuthScreen modo="register" />;
}
