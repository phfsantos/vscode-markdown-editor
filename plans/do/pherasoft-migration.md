# Move Markdown Studio to Pherasoft

**Goal.** Transfer the existing GitHub repository to the Pherasoft organization, make it a standalone repository, and migrate the extension to a Pherasoft publisher on Visual Studio Marketplace and Open VSX. Release ProjectMind compatibility ahead of the publisher cutover. This supports Markdown Studio's release goals `g-2026-release` and `g-2026-release-gate`.

## Current state

- The checked-out `diff-view-overhaul` branch is clean and tracks `origin/diff-view-overhaul`. Other branches contain local-only commits. The GitHub default branch is `master`. The current branch manifest is version `0.5.17`, with ID `phfsantos.markdown-editor`.
- `origin/master` still has the older publish-on-any-tag workflow. The checked-out branch has the newer `v*` tag filter, tag/version validation and shared VSIX. The publisher release must use a commit with the newer workflow and all migration changes.
- The GitHub repository is public (ID `808692493`), forks `zaaack/vscode-markdown-editor`, and reports about 27 MB and no child forks. It has one star and at least one closed PR. The preflight returned no remote tags or GitHub releases. The CLI account has source push access and reported `admin:false`; an authorized repository admin must initiate transfer.
- `Pherasoft` is a GitHub organization. The same-name path returned HTTP 404 for the current credential. Check for same-name repositories and forks in the same network with an authorized destination account.
- Exact public registry lookups returned no match for `phfsantos.markdown-editor` in Marketplace and HTTP 404 in Open VSX. Publisher dashboards and prior install continuity are unverified. `pherasoft.markdown-editor` is the proposed new ID. Confirm its availability and the display name with each registry.
- GitHub ownership and publisher identity are independent. ProjectMind's activity bridge explicitly discovers `phfsantos.markdown-editor`; the publisher cutover therefore needs a ProjectMind update.

## Execution checklist

### 1. Preserve the checkout and repository metadata

- [ ] **[devops · devops-automation]** Run `git status --short --branch`, `git branch -vv`, `git remote -v`, and `git ls-remote --heads --tags origin`. Make a private backup directory with `migration_dir="$(mktemp -d /tmp/markdown-studio-migration.XXXXXX)"`. Run `git bundle create "$migration_dir/markdown-studio.bundle" --all` and `git bundle verify "$migration_dir/markdown-studio.bundle"`. Take a separate backup of any working-tree or untracked edits present at execution time. Keep the verified bundle and snapshots in durable private storage before transfer.
- Record local-only branches and ahead commits, including `feature/vscode-llm-release`, `feature/vscode-obsidian-release`, and `polish-before-release-astra`. Keep the current folder and push only intended branches by explicit name. A push of a `v*` tag can publish the extension.
- With admin visibility, save repository metadata, refs, issue/PR history, releases, rulesets or branch protection, Actions workflows and environments, webhook/deploy-key configuration and secret names. Keep the snapshots private and exclude secret values.
- **Verification.** Keep the successful bundle verification, branch/refs snapshot and GitHub metadata export, including any permission gaps. Git and access to the source are required.

### 2. Transfer GitHub ownership and update the existing clone

- [ ] **[devops · devops-automation]** An authorized source repository admin transfers the existing repository in Settings → General → Danger Zone → Transfer ownership. Verify destination access and the new canonical URL before repointing local clones. Keep the old GitHub path unused so its redirects remain available. [GitHub repository transfer](https://docs.github.com/en/repositories/creating-and-managing-repositories/transferring-a-repository)
- Use `gh api repos/Pherasoft/vscode-markdown-editor --jq '{id,full_name,fork,default_branch,permissions}'` and compare `git ls-remote --heads --tags git@github.com:Pherasoft/vscode-markdown-editor.git` with the baseline. Expect the original repository ID and `master` immediately after transfer.
- Run `git remote set-url origin git@github.com:Pherasoft/vscode-markdown-editor.git`, `git fetch --prune origin`, and `git branch -vv`. If the clone has a separate push URL, update it too. Check access without changing refs with `git push --dry-run origin HEAD:refs/heads/diff-view-overhaul` from `diff-view-overhaul`.
- **Verification.** Retain REST output, matching refs, the old URL's redirect, the dry-run result, branch tracking, and a comparison of Actions access/configuration. The same clone, branch names and local work can continue through this move.

### 3. Detach on GitHub and remove the local upstream

- [ ] **[devops · devops-automation]** Once transfer is verified, review detachment with the destination admin. GitHub's self-service option appears applicable to this public fork with no children and size below 1 GB. It is permanent and can discard repository metadata, including the closed PR and star. Ask GitHub Support about history-preserving detachment if that history matters. Use the authorized path after reviewing the live warnings and snapshot. [GitHub fork detachment](https://docs.github.com/en/pull-requests/how-tos/work-with-forks/detaching-a-fork)
- Verify `gh api repos/Pherasoft/vscode-markdown-editor --jq '{id,full_name,fork,parent:.parent.full_name,source:.source.full_name,default_branch}'`. Compare refs, redirect and repo settings against the snapshot. Restore applicable settings and document metadata loss. The bundle recovers Git history. The metadata export provides a separate archive.
- Inspect `git for-each-ref refs/remotes/upstream` and `git branch -vv`. Preserve any needed upstream-only tips as local refs, then run `git remote remove upstream`. No local branch tracked that remote at preflight.
- **Verification.** Retain REST output showing `fork:false` and absent parent/source, matching Git refs, settings comparison and `git remote -v` showing only `origin`. Keep `LICENSE` and applicable notices and attribution in the repository.

### 4. Update repository references

- [ ] **[code · coding]** Update repository URL in `package.json` and active repository links in `README.md`, `PUBLISHING_CHECKLIST.md`, and any live metadata found by `git grep -n -i 'phfsantos/vscode-markdown-editor\|phfsantos:vscode-markdown-editor'`. Keep historical evidence accurate. Author credits, dependency scopes and funding accounts each refer to separate identities.
- **Verification.** Keep the diff, audit every remaining match, check the new repository URL and verify packaged links and README image resolution at the intended Git ref. This is a metadata change.

### 5. Resolve the publishing route

- [ ] **[researcher · documentation]** While the GitHub work proceeds, verify publisher access and exact ID/name availability on both registries. Confirm existing listing visibility through the authorized publisher dashboards. If a listing exists, ask its registry whether an assisted move keeps its listing UUID, installs, automatic updates, reviews, links and version history. Record the answer per registry. If the new name is unavailable, use a registry-approved name and update the ProjectMind work before implementation. [Marketplace publishing and support](https://code.visualstudio.com/api/working-with-extensions/publishing-extension) · [Open VSX namespace access](https://github.com/eclipse-openvsx/openvsx/wiki/Namespace-Access)
- If a prior listing exists and an assisted move cannot preserve continuity, publish a replacement and use the supported deprecation/replacement mechanism after it is live. Existing installations may need a user-driven switch. If there is no prior listing, use the first-publish path for that registry. A publisher membership change is available if preserving the exact old ID becomes the priority.
- **Verification.** Save exact-ID public query results and any available redacted dashboard/support response. The production release uses the confirmed ID and publication permissions. A public lookup returning no match is insufficient to prove dashboard status.

### 6. Migrate Markdown Studio's extension identity

- [ ] **[code · tdd]** Add failing tests for the new ID, navigation URI and Outlook callback. Update the root `package.json`, `src/navigation/MarkdownLinkTarget.ts`, `src/services/calendar/OAuthCallbackHandler.ts`, `src/services/calendar/OutlookCalendarProvider.ts`, and the associated package and URI tests. Derive the active URI authority from the installed identity where feasible. Register the matching redirect with the Outlook OAuth app where applicable. Existing deep links with the old authority still address the old extension, so document how to replace them.
- Keep the `markdown-editor` view type, command IDs, settings keys and extension API v1 stable. Update hardcoded lookups and identity assertions in `scripts/inspect-vsix.cjs`, `scripts/`, `test/ui/`, and `test/fixtures/`, plus user-facing docs, badges and recommendations. Keep intentional legacy fixtures. Recommend one active copy because both share contribution IDs.
- Test the migration of extension-scoped state and synced editor options in isolated profiles. Preserve any needed non-secret state with a targeted export/import or document what resets. Expect affected calendar accounts to need reauthentication and keep tokens out of migration artifacts. Markdown files and settings can be verified independently of extension state. [VS Code storage APIs](https://code.visualstudio.com/api/extension-capabilities/common-capabilities#data-storage)
- **Verification.** Run `yarn vitest run test/package-layout.test.js test/source-navigation.test.ts test/extension-uri-handler.test.ts` and `yarn test`. Keep nonzero test counts, a state migration matrix and evidence for both URI paths. Use mocked OAuth for deterministic checks and record any unavailable live-provider validation.

### 7. Ship ProjectMind compatibility

- [ ] **[code · tdd]** In ProjectMind, change `src/services/markdownStudio/markdownStudioHost.ts` to use the confirmed new ID with legacy fallback. Keep the API v1 and command path. Select the provider deterministically when both exist. Update the setting description in `package.json` and current integration docs/comments.
- [ ] **[qa · test-generation]** Add focused coverage in `test/unit/services/markdownStudio/markdownStudioHost.test.ts` for old-only, new-only, neither, both, export compatibility and command fallback. Run `npx vitest run test/unit/services/markdownStudio/markdownStudioHost.test.ts` and `npm run typecheck`. Use the ProjectMind native VS Code runner and an isolated plan fixture with the legacy and new VSIX installed in separate profiles. Assert the plan-step indicator appears during execution and clears on finish. Add and run an ExTester case via `npm run test:ui -- --grep 'Markdown Studio'` if no matching case exists.
- [ ] **[devops · devops-automation]** Release the compatibility build through ProjectMind's authorized release workflow. Install that published build with the new Markdown Studio VSIX in a clean profile and repeat the activity check before publishing Markdown Studio under the new ID.
- **Verification.** Retain the targeted test results, native host logs, fixture state, published compatibility version and release link. The final ID from step 5 is required before the change. A real VS Code/ChromeDriver setup and both VSIX artifacts are required for the profile checks.

### 8. Rehearse and publish Markdown Studio

- [ ] **[devops · devops-automation]** Verify Actions permissions and publisher credentials. Integrate the modern workflow and release changes into the intended release branch before tagging. Inspect the intended commit with `git show HEAD:.github/workflows/main.yml` from that branch. The modern `v*` workflow uses `OPEN_VSX_TOKEN` and `VS_MARKETPLACE_TOKEN`, publishes to Open VSX first and then sends the same VSIX to Marketplace. Verify destination credentials and avoid pushing tags during rehearsal.
- Use Node 20, Yarn and Chromium. Run the current `PUBLISHING_CHECKLIST.md` build, test and package commands, including `yarn lint`, `yarn test`, `yarn test:browser`, the tag/version check, the pinned VSCE, `scripts/inspect-vsix.cjs`, and `shasum -a 256` of the inspected VSIX. Run the existing `MARKDOWN_UI_VSIX` release suite with matching ChromeDriver and VS Code in isolated profiles. Verify Markdown open/edit/save, editor association, URI navigation and the ProjectMind indicator with the compatibility release.
- After authorized approval to publish and the completed ProjectMind rollout, push the next unused release tag from the verified commit. Watch the workflow and verify the ID and version in both registries. Install from Marketplace in a clean profile and check the Open VSX artifact separately.
- If only one registry publishes, reconcile the observed IDs/versions and retry only the missing registry using the same verified VSIX. Retain the confirmed legacy listing through the transition where it exists. For a bad release, fix forward with a new version and keep the existing working distribution available as applicable.
- **Verification.** Save the CI run URL, final VSIX manifest and hash, native runner results and registry query outputs. If applicable, record the verified legacy handoff and migration instructions.

## Acceptance criteria

1. GitHub shows `Pherasoft/vscode-markdown-editor`, a standalone repository with matching pre-cutover ref SHAs. The verified bundle contains local work. `origin` and branch tracking point to the new URL, and the local `upstream` is gone.
2. The GitHub settings and metadata comparison records retention, restoration or loss after detachment, and the tracked license and applicable attribution are intact.
3. The inspected VSIX has the confirmed new ID. Both registry queries show the expected version after authorization. The release record captures first-publish, transfer or replacement evidence as applicable.
4. An isolated VS Code install preserves Markdown editing, settings and navigation. ProjectMind's published compatibility build displays and clears plan activity with the new identity, with legacy compatibility covered by the separate profile.
