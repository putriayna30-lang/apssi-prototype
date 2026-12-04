export function safeAuthRedirect(value: unknown): string {
  return typeof value === "string" && value.startsWith("/") && !value.startsWith("//")
    ? value
    : "/account";
}

export function authCallbackUrl(origin: string): string {
  return new URL("/auth/callback", origin).toString();
}
