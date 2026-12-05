import { type PrismaClient } from "@prisma/client";
import { type Config } from "./config.js";
import { type AppleIdentity } from "./modules/auth/apple.js";
import { type GitHubApi } from "./modules/connectors/connector.js";
import { type ImageDescriber } from "./modules/generation/image-description.js";
import { type LlmProvider } from "./modules/generation/llm.js";

export type GoogleTokenVerifier = (idToken: string, audience: string) => Promise<string | null>;
export type AppleTokenVerifier = (idToken: string, audiences: string[]) => Promise<AppleIdentity | null>;

/** Everything a request handler may touch, injected so tests can swap each part. */
export type Deps = {
  db: PrismaClient;
  config: Config;
  /** Null when no AI provider is configured; generation then answers 503. */
  llm: LlmProvider | null;
  /** Vision model that describes attached reference images; null when unavailable. */
  imageDescriber: ImageDescriber | null;
  /** Public GitHub API reader; GitHub data sources carry their own username. */
  github: GitHubApi;
  googleTokenVerifier: GoogleTokenVerifier;
  appleTokenVerifier: AppleTokenVerifier;
};
