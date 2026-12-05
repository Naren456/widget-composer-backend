import { OAuth2Client } from "google-auth-library";

const client = new OAuth2Client();

export async function verifyGoogleIdToken(idToken: string, audience: string): Promise<string | null> {
  const ticket = await client.verifyIdToken({ idToken, audience });
  return ticket.getPayload()?.sub ?? null;
}
