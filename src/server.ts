import { buildApp } from "./app.js";
import { imageDescriberSettings, loadConfig, llmSettings } from "./config.js";
import { connectDatabase } from "./db/client.js";
import { githubPublicApi } from "./modules/connectors/github-api.js";
import { verifyAppleIdToken } from "./modules/auth/apple.js";
import { verifyGoogleIdToken } from "./modules/auth/google.js";
import { langChainProvider } from "./modules/generation/langchain.js";
import { langChainImageDescriber } from "./modules/generation/image-description.js";

const config = loadConfig();
const db = await connectDatabase(config.DATABASE_URL);

const llmConfig = llmSettings(config);
const llm = llmConfig ? langChainProvider(llmConfig) : null;
const describerConfig = imageDescriberSettings(config);
const imageDescriber = describerConfig ? langChainImageDescriber(describerConfig) : null;
if (!llmConfig) console.warn("No LLM API key is set: widget generation will answer 503.");

const isServerless = Boolean(process.env.VERCEL);
if (!isServerless) {
  console.log(`Web research uses SearXNG at ${config.SEARXNG_URL} (no search API key required).`);
}
if (config.NODE_ENV === "production") {
  if (/^(?:https?:\/\/)?(?:localhost|127\.0\.0\.1)(?::|\/|$)/.test(config.SEARXNG_URL)) {
    console.warn("SEARXNG_URL points at localhost; web research will fail in production. Set a reachable SearXNG base URL.");
  }
  if (/^(?:https?:\/\/)?(?:localhost|127\.0\.0\.1)(?::|\/|$)/.test(config.PUBLIC_API_URL)) {
    console.warn("PUBLIC_API_URL points at localhost; callback and asset URLs will be wrong in production.");
  }
}

const app = buildApp({
  db,
  config,
  llm,
  imageDescriber,
  github: githubPublicApi(),
  googleTokenVerifier: verifyGoogleIdToken,
  appleTokenVerifier: verifyAppleIdToken,
});

// Vercel serves the default export as a Vercel Function; a long-running host listens.
if (!isServerless) {
  const server = app.listen(config.PORT, "0.0.0.0", () => {
    console.log(`WidgetComposer API running on port ${config.PORT}`);
  });

  const shutdown = () => {
    server.close(async (error) => {
      if (error) {
        console.error("Error shutting down API:", error);
        process.exitCode = 1;
      }
      await db.$disconnect();
    });
  };

  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
}

export default app;
