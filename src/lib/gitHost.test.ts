import { describe, expect, it } from "vitest";
import { parseGitRemote } from "@/lib/gitHost";

describe("parseGitRemote", () => {
  it.each([
    ["https://github.com/Nergy101/Harbor.git", "github", "Nergy101/Harbor"],
    ["git@github.com:Nergy101/Harbor.git", "github", "Nergy101/Harbor"],
    ["https://dev.azure.com/org/Proj/_git/Repo", "azure-devops", "Proj/Repo"],
    ["https://org@dev.azure.com/org/Proj/_git/Repo", "azure-devops", "Proj/Repo"],
    ["https://cito-ivit.visualstudio.com/Cito/_git/Cito.EVS.Data.Store", "azure-devops", "Cito/Cito.EVS.Data.Store"],
    ["git@ssh.dev.azure.com:v3/org/Proj/Repo", "azure-devops", "Proj/Repo"],
    ["https://gitlab.com/group/sub/repo.git", "gitlab", "sub/repo"],
    ["https://codeberg.org/me/thing", "codeberg", "me/thing"],
    ["ssh://git@gitea.example.com:2222/me/thing.git", "gitea", "me/thing"],
    ["https://bitbucket.org/team/repo.git", "bitbucket", "team/repo"],
    ["https://git.example.com/me/repo.git", "generic", "me/repo"],
  ])("%s", (url, kind, repo) => {
    expect(parseGitRemote(url)).toMatchObject({ kind, repo });
  });

  it("never exposes credentials from the URL", () => {
    const remote = parseGitRemote("https://user:s3cret@github.com/o/r.git");
    expect(JSON.stringify(remote)).not.toContain("s3cret");
  });

  it("returns null for nothing or garbage", () => {
    expect(parseGitRemote(null)).toBeNull();
    expect(parseGitRemote("not a url")).toBeNull();
  });
});
