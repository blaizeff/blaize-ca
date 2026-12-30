/** What Cloudflare gives the Worker: see wrangler.jsonc, and .env.example for the last three. */
export interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
  MESSAGES: { limit(of: { key: string }): Promise<{ success: boolean }> };
  RESEND_API_KEY?: string;
  MESSAGE_FROM?: string;
  MESSAGE_TO?: string;
}
