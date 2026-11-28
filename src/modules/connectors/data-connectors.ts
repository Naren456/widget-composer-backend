import { HttpError } from "../../lib/errors.js";
import {
  type DataSource,
  type GitHubDataSource,
  type NewsDataSource,
  type WebsiteDataSource,
} from "../../spec/widget-spec.js";
import { type ConnectorRuntimeContext } from "./data-connector.js";
import { runQuery, sampleData, type SourceData } from "./github.js";
import { connectorHttpError } from "./connector.js";
import { fetchNewsFeed } from "../widget-data/news.js";
import { fetchWebsitePage } from "../widget-data/website.js";

// --- Connection status ---

export type ConnectionStatus = "connected" | "not_configured" | "not_connected" | "needs_reauth";

export async function connectorConnectionStatus(
  source: DataSource,
  _context: ConnectorRuntimeContext,
): Promise<ConnectionStatus> {
  if (source.connector === "github") return source.user ? "connected" : "not_configured";
  return "connected";
}

export function requireConnectorConnection(source: DataSource, status: ConnectionStatus): void {
  if (source.connector === "github" && status === "not_configured") {
    throw new HttpError(409, "CONNECTOR_REQUIRED", "This widget needs a GitHub username. Regenerate it naming the GitHub user to show.");
  }
}

// --- Data fetching ---

export async function fetchConnectorData(
  source: DataSource,
  context: ConnectorRuntimeContext,
): Promise<SourceData> {
  switch (source.connector) {
    case "github":
      if (!(source as GitHubDataSource).user) {
        throw new HttpError(409, "CONNECTOR_REQUIRED", "This widget needs a GitHub username. Regenerate it naming the GitHub user to show.");
      }
      return runQuery(context.github, (source as GitHubDataSource).query, (source as GitHubDataSource).user!);
    case "website":
      return fetchWebsitePage((source as WebsiteDataSource).url, { imageIndexes: context.imageIndexes });
    case "news":
      return fetchNewsFeed((source as NewsDataSource).url, { imageIndexes: context.imageIndexes });
  }
}

export function sampleConnectorData(source: DataSource): SourceData | null {
  if (source.connector === "github") return sampleData((source as GitHubDataSource).query);
  return null;
}

export function connectorError(error: unknown): HttpError | null {
  return connectorHttpError(error);
}
