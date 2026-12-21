// ScopeRivet Forge Backend Entrypoint
// Declares manifest.yml handlers: index.handler, index.getIssueSpecContract, index.flagScopeDrift
// 100% Free · Runs on Atlassian · Zero External Egress

import ResolverModule, { type Request as ForgeResolverRequest } from "@forge/resolver";
import api, { route, storage } from "@forge/api";
import { adfToPlainText, buildCommentAdf, type AdfDoc } from "./backend/adfUtils";
import {
  createScopeRivetService,
  type AtlassianAdapter,
  type ConfluenceContextResult,
  type JiraIssueContext,
  type StorageAdapter,
} from "./backend/panelService";

interface JiraRemoteLink {
  application?: { type?: string };
  object?: { url?: string };
}

function extractConfluencePageIds(remoteLinks: JiraRemoteLink[]): string[] {
  const ids = new Set<string>();
  for (const link of remoteLinks) {
    const url = link.object?.url ?? "";
    const match = url.match(/\/pages\/(\d+)/);
    if (match?.[1]) {
      ids.add(match[1]);
    }
  }
  return Array.from(ids).slice(0, 3);
}

const forgeStorageAdapter: StorageAdapter = {
  async get<T>(key: string): Promise<T | undefined> {
    return (await storage.get(key)) as T | undefined;
  },
  async set<T>(key: string, value: T): Promise<void> {
    await storage.set(key, value as Parameters<typeof storage.set>[1]);
  },
};

const forgeAtlassianAdapter: AtlassianAdapter = {
  async getIssue(issueKey: string): Promise<JiraIssueContext> {
    const res = await api
      .asUser()
      .requestJira(route`/rest/api/3/issue/${issueKey}?fields=summary,description`);

    if (!res.ok) {
      throw new Error("JIRA_ISSUE_READ_FAILED");
    }

    const data = (await res.json()) as {
      key?: string;
      fields?: { summary?: string; description?: unknown };
    };

    let linkedConfluencePageIds: string[] = [];
    try {
      const linkRes = await api
        .asUser()
        .requestJira(route`/rest/api/3/issue/${issueKey}/remotelink`);
      if (linkRes.ok) {
        const links = (await linkRes.json()) as JiraRemoteLink[];
        linkedConfluencePageIds = extractConfluencePageIds(Array.isArray(links) ? links : []);
      }
    } catch {
      // Non-fatal: continue Jira-only if remote links cannot be queried
    }

    return {
      issueKey: data.key ?? issueKey,
      summary: data.fields?.summary ?? "",
      descriptionText: adfToPlainText(data.fields?.description),
      descriptionAdf: data.fields?.description ?? null,
      linkedConfluencePageIds,
    };
  },

  async getConfluenceSummary(pageIds: string[]): Promise<ConfluenceContextResult> {
    if (pageIds.length === 0) {
      return { summary: "", unavailable: false };
    }

    const excerpts: string[] = [];
    let anyFailed = false;

    for (const pageId of pageIds.slice(0, 3)) {
      try {
        const res = await api
          .asUser()
          .requestConfluence(route`/wiki/api/v2/pages/${pageId}?body-format=atlas_doc_format`);
        if (!res.ok) {
          anyFailed = true;
          continue;
        }
        const page = (await res.json()) as {
          title?: string;
          body?: { atlas_doc_format?: { value?: string } };
        };
        const rawAdf = page.body?.atlas_doc_format?.value;
        let bodyText = "";
        if (rawAdf) {
          try {
            bodyText = adfToPlainText(JSON.parse(rawAdf));
          } catch {
            bodyText = "";
          }
        }
        const line = [page.title, bodyText.slice(0, 400)].filter(Boolean).join(": ");
        if (line) {
          excerpts.push(line);
        }
      } catch {
        anyFailed = true;
      }
    }

    return {
      summary: excerpts.join("\n"),
      unavailable: anyFailed && excerpts.length === 0,
    };
  },

  async updateIssueDescription(issueKey: string, description: AdfDoc): Promise<void> {
    const res = await api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        fields: {
          description,
        },
      }),
    });

    if (!res.ok) {
      throw new Error("JIRA_ISSUE_WRITE_FAILED");
    }
  },

  async addIssueComment(issueKey: string, commentText: string): Promise<void> {
    const res = await api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}/comment`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        body: buildCommentAdf(commentText),
      }),
    });

    if (!res.ok) {
      throw new Error("JIRA_COMMENT_WRITE_FAILED");
    }
  },
};

const service = createScopeRivetService({
  storage: forgeStorageAdapter,
  atlassian: forgeAtlassianAdapter,
});

function resolveIssueKey(payload?: { issueKey?: string }, context?: Record<string, unknown>): string {
  if (payload?.issueKey && typeof payload.issueKey === "string") {
    return payload.issueKey.trim();
  }
  const ext = context?.extension as { issue?: { key?: string } } | undefined;
  if (ext?.issue?.key) {
    return ext.issue.key.trim();
  }
  throw new Error("MISSING_ISSUE_KEY");
}

type ResolverInstance = {
  define(
    key: string,
    cb: (req: ForgeResolverRequest<Record<string, unknown>>) => Promise<unknown>
  ): ResolverInstance;
  getDefinitions(): unknown;
};

const ResolverCtor = (
  (ResolverModule as unknown as { default?: new () => ResolverInstance }).default ??
  (ResolverModule as unknown as new () => ResolverInstance)
);

const resolver = new ResolverCtor();

resolver.define("getInitialState", async ({ payload, context }) => {
  const issueKey = resolveIssueKey(
    payload as { issueKey?: string },
    context as Record<string, unknown>
  );
  return service.getInitialState(issueKey);
});

resolver.define("runAudit", async ({ payload, context }) => {
  const issueKey = resolveIssueKey(
    payload as { issueKey?: string },
    context as Record<string, unknown>
  );
  return service.runAudit(issueKey);
});

resolver.define("applyGwt", async ({ payload, context }) => {
  const typedPayload = (payload ?? {}) as { issueKey?: string; confirmReplace?: boolean };
  const issueKey = resolveIssueKey(typedPayload, context as Record<string, unknown>);
  return service.applyGwt(issueKey, { confirmReplace: Boolean(typedPayload.confirmReplace) });
});

resolver.define("relockBaseline", async ({ payload, context }) => {
  const issueKey = resolveIssueKey(
    payload as { issueKey?: string },
    context as Record<string, unknown>
  );
  return service.relockBaseline(issueKey);
});

resolver.define("postDriftComment", async ({ payload, context }) => {
  const issueKey = resolveIssueKey(
    payload as { issueKey?: string },
    context as Record<string, unknown>
  );
  return service.postDriftComment(issueKey);
});

export const handler = resolver.getDefinitions();

export async function getIssueSpecContract(payload: { issueKey?: string }) {
  const issueKey = resolveIssueKey(payload);
  return service.getIssueSpecContract(issueKey);
}

export async function flagScopeDrift(payload: { issueKey?: string; postComment?: boolean }) {
  const issueKey = resolveIssueKey(payload);
  return service.flagScopeDrift(issueKey, Boolean(payload?.postComment));
}
