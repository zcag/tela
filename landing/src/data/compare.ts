// Data for the /compare/<slug> pages. One entry per competitor; the page
// template (src/pages/compare/[slug].astro) and the sitemap read from here.
//
// Voice: plain, capability-first, honest — matches Compare.astro. Each page
// concedes what the competitor still does better (the "when X is better" line).
//
// FACTS about tela, all verified against the code + the user-facing docs in
// tela space 16 (do not add a claim you have not checked there):
//   - Canonical markdown. `pages.body` is markdown forever, no block table, so
//     export is a copy rather than a conversion (backend/internal/api/md_export.go).
//   - Ask/search: ranked Postgres FTS always, plus semantic retrieval over
//     pgvector with cited, streaming answers. The semantic half needs an
//     embedder (+ an LLM for Ask) — provided on cloud, BYO when self-hosting —
//     so never phrase it as unconditional. Full-text is unaffected either way.
//   - MCP: built into the backend, ~48 scoped tools, read AND write, hosted at
//     telawiki.com/api/mcp, plus an npm proxy and a Claude Code plugin. Do NOT
//     restate a tool count here — it stales; docs/mcp-rewrite.md is canonical.
//   - Atlas: git repos + Jira → a cited wiki, audited against a deterministic
//     spine (routes, flags, env vars, models) for coverage; free core, uncapped
//     on self-host, source/refresh caps on cloud plans.
//   - Two-way sync: /dav/ WebDAV tree, PAT-as-password, any WebDAV client; and
//     rclone bisync with server-side merge, generated for you by Settings → Sync.
//   - Public spaces: whole-space publish, no-login reader, /{handle}/{space}
//     URLs, RSS, sitemap/OG/JSON-LD, /discover. Custom domains are a DIFFERENT
//     feature — a white-label front door for the logged-in app, deliberately
//     noindex — never sell them as a publishing surface.
//   - Page types: decks (Slidev; present live, export PDF/PPTX/PNG), sheets
//     (formulas, conditional formatting, CSV/XLSX in and out, multiplayer),
//     mermaid, Excalidraw drawings — all still plain markdown underneath.
//   - Trust: per-page freshness/provenance/dispute strip + a space Health tab;
//     the same `epistemic` block reaches agents on get_page. Needs an LLM.
//   - DO NOT CLAIM (checked, and not true today): SAML; SCIM; a Confluence or
//     Notion importer; zip *import* (import takes a markdown folder — the zip
//     is the EXPORT side); Atlas connectors beyond git and Jira; a link-
//     suggestion or overlap UI (both are agent/API-only); a listing in the
//     Claude connector directory (ChatGPT's is live, Claude's is submitted).
//   - Open core, and say so where the argument is about licensing: the whole
//     product is AGPL; an Enterprise add-on covers SSO/SCIM/audit/advanced RBAC
//     (docs/licensing.md). Claiming "AGPL end to end" while dinging Docmost or
//     AFFiNE for open-core is the hypocrisy to avoid — TELA_LICENSE_CORE exists
//     for exactly those pages.
//
// The real differentiator is ATLAS + open-source/self-host/markdown ownership —
// NOT "they have no MCP": Notion, Confluence, GitBook, Outline, Docmost, Wiki.js,
// XWiki, Slite, Nuclino, Coda, Mintlify, AFFiNE, AppFlowy, Logseq and Backstage
// all ship one (rechecked December 2026; these change fast). Only ever say a competitor
// has no OFFICIAL MCP server, only when it was actually checked, and say what
// does exist (community projects, or an official server that covers something
// other than the docs — Backstage's exposes the catalog, GitHub's ships no wiki
// tools).
// Pick 5-7 rows that fit THIS opponent; pasting every constant onto every page
// reads as a template and buries the axis that actually decides it.
// Keep compare pages price-agnostic on purpose (durability): say "self-host free
// · free cloud tier", not concrete numbers — so a pricing change never stales
// these. Canonical prices live in docs/editions-and-pricing.md + the landing.

export interface CompareRow {
  /** Comparison dimension. */
  feature: string;
  /** tela's value. */
  tela: string;
  /** the competitor's value. */
  them: string;
}

export interface Competitor {
  slug: string;
  /** Proper display name, e.g. "Notion". */
  name: string;
  seoTitle: string;
  metaDescription: string;
  /** The H1 / page heading. */
  heading: string;
  /** Lead paragraph (plain text). */
  lead: string;
  rows: CompareRow[];
  /** "Why teams switch" bullets. */
  whySwitch: string[];
  /** Honest "when <competitor> is the better choice". */
  whenBetter: string;
  /**
   * Answer to "Does <name> have an MCP server?" (FAQ + FAQPage JSON-LD). Same
   * facts as the MCP row, as full sentences, then tela's side.
   */
  mcpAnswer: string;
  /** Short source note (where the competitor facts came from). */
  source: string;
  /**
   * Human-readable last-verified date for THIS entry, e.g. "September 9, 2026".
   * Optional: entries omit it and fall back to COMPARE_UPDATED, so a page only
   * claims a fresher date when its facts were actually re-checked.
   */
  updated?: string;
  /**
   * Extra prose sections for an entry whose searchers ask questions the table
   * can't answer (e.g. "is GitBook open source?"). Each `html` is trusted,
   * hand-written markup rendered after the table.
   */
  sections?: { heading: string; html: string }[];
  /** Entry-specific FAQ, appended to the generic three (page + FAQPage JSON-LD). */
  faqs?: { q: string; a: string }[];
  /** Slugs of other compare pages to link under "Related comparisons". */
  related?: string[];
}

/**
 * Fallback "last updated" for entries with no `updated` of their own. It renders
 * as "tela facts current as of …", so bump it when the TELA side is re-checked
 * against the code + space 16 — a competitor's own last-verified date lives in
 * its `source` line, and re-dating that needs the competitor re-checked too.
 */
export const COMPARE_UPDATED = 'September 9, 2026';

const TELA_LICENSE = 'Open source (AGPL-3.0)';
/**
 * For pages whose argument IS the licence shape (Docmost, AppFlowy, AFFiNE).
 * tela is open core too — saying "AGPL end to end" there would be dishonest.
 * The real distinction is WHAT each side gates, so the row says it out loud.
 */
const TELA_LICENSE_CORE =
  'AGPL-3.0 — the whole product is the free core; a paid Enterprise add-on covers per-org SSO and audit logs';
const TELA_SELFHOST = 'Yes — self-host free, plus a free cloud tier';
const TELA_STORAGE = 'Canonical markdown you own — export is a copy, not a conversion';
const TELA_ASK =
  'Built in — ranked full-text always, plus semantic Ask that cites its sources (self-host brings its own model)';
const TELA_MCP = 'Built in — agents read and write, scoped per token, over a hosted endpoint';
const TELA_ATLAS = 'Yes — Atlas builds a cited, coverage-checked wiki from git repos and Jira';
/** The row Obsidian/Logseq/repo-docs pages turn on. Mount it, or bisync it. */
const TELA_SYNC =
  'Two-way — mount /dav/ as a folder of .md files with any WebDAV client, or bisync it with rclone';
const TELA_PUBLIC =
  'Publish a whole space to the open web — no-login reader, clean /handle/space URLs, RSS and a sitemap';
const TELA_PAGETYPES =
  'Docs, presentations and spreadsheets are all page types — plus mermaid, drawings and charts';
const TELA_COLLAB = 'Yes — real-time multiplayer on documents and spreadsheets';
const TELA_TEAM =
  'Organizations, groups, per-space roles, invite by email, Google/Microsoft/GitHub sign-in; per-org SSO on Enterprise';
/** The asymmetry that makes tela cheap to drive from an agent. */
const TELA_UNMETERED =
  'Unmetered on every tier — an agent driving tela over MCP runs on your model and your tokens';

export const competitors: Competitor[] = [
  {
    slug: 'notion',
    name: 'Notion',
    seoTitle: 'Self-hosted Notion alternative, free and open source | tela',
    metaDescription:
      'Notion can\'t be self-hosted. tela can: an open-source (AGPL) team wiki you run free on your own server, with markdown you own, cited AI answers and an MCP server.',
    heading: 'The open-source, self-hostable Notion alternative',
    lead: 'Notion is a strong all-round workspace, but your pages live in a proprietary block database, it is cloud-only, and nothing in it writes your docs from your code. tela is markdown-native, self-hostable, and agent-native: the same pages are files on your disk if you want them to be, Atlas generates a cited wiki straight from your git repos and Jira, and presentations and spreadsheets are page types rather than a second product.',
    rows: [
      { feature: 'Storage', tela: TELA_STORAGE, them: 'Proprietary block database; markdown is an export format' },
      { feature: 'Self-hostable', tela: TELA_SELFHOST, them: 'No — cloud only' },
      { feature: 'Ask your docs (AI)', tela: TELA_ASK, them: 'Notion AI: a trial on Free and Plus, monthly credits on Business and up' },
      { feature: 'Agents read & write (MCP)', tela: TELA_MCP, them: 'Official hosted MCP server that reads and writes, on every plan' },
      { feature: 'Generate docs from your code', tela: TELA_ATLAS, them: 'No' },
      { feature: 'Keep a copy on your own disk', tela: TELA_SYNC, them: 'Your pages live in Notion; the way out is an export' },
    ],
    sections: [
      {
        heading: 'Can you self-host Notion?',
        html: "<p>No. Notion is cloud only: there is no self-hosted or on-premises edition on any plan. The closest it comes is offline mode, which keeps pages you mark available offline on your desktop and phone, but your workspace still lives on Notion's servers.</p>\n<p>If you need your team's docs on your own server, you need a different tool. tela is open source (AGPL) and self-hosts free from Docker for any number of users, with markdown you own. The <a href=\"/alternatives/self-hosted-notion/\">list of self-hosted Notion alternatives</a> covers the others, including AppFlowy, AFFiNE, Docmost and Outline, with the catch for each.</p>",
      },
    ],
    whySwitch: [
      'Your docs write themselves — point Atlas at a repo or Jira project and it generates a cited, coverage-checked wiki, audited against the code’s real surface for what it still does not cover.',
      'Own your content as portable markdown — export is a copy, not a lossy converter out of a block store, and a two-way sync keeps the same pages as .md files in a folder you control.',
      'Self-host on your own infrastructure, or use the free cloud tier.',
    ],
    mcpAnswer:
      'Yes. Notion runs an official hosted MCP server that reads and writes pages, and it works on every plan; a few extras, such as searching connected apps, need Business with Notion AI. tela\'s MCP server is built in too: agents search, read and write your wiki, scoped per token and unmetered on every tier, and you can self-host the whole thing.',
    whenBetter:
      'Notion is years ahead on databases, templates, and all-round polish. If you want a relational workspace — trackers, project boards, lightweight apps — rather than a wiki, Notion is the better tool.',
    source: 'notion.com/pricing and developers.notion.com MCP guide (verified December 2026).',
    updated: 'December 20, 2026',
    faqs: [
      {
        q: 'Can I run Notion locally or on my own server?',
        a: 'No. Notion has no self-hosted edition. Offline mode keeps selected pages on your devices, but the workspace stays in Notion\'s cloud. Self-hostable alternatives include tela, AppFlowy, AFFiNE, Docmost and Outline.',
      },
    ],
    related: ['confluence', 'coda', 'obsidian', 'affine', 'appflowy', 'gitbook'],
  },
  {
    slug: 'confluence',
    name: 'Confluence',
    seoTitle: 'Self-hosted Confluence alternative with AI built in | tela',
    metaDescription:
      'A lighter, open-source Confluence alternative you can self-host free. Markdown you own, cited answers over your docs, agents over MCP, and docs written from your code.',
    heading: 'A Confluence alternative your engineers will actually trust',
    lead: 'Confluence is heavy and its AI (Rovo) is metered in credits, with the better AI on higher tiers. And like every incumbent, it cannot write your docs from your source. tela is the lightweight, markdown-native, AI-native opposite — Atlas keeps the wiki generated and current from your git repos and Jira, and every page carries a freshness and provenance line so you can see which pages have quietly rotted.',
    rows: [
      { feature: 'Feel', tela: 'Fast, markdown-native, clean editor', them: 'Heavy; proprietary editor' },
      { feature: 'Storage', tela: TELA_STORAGE, them: 'Its own storage format, not markdown' },
      { feature: 'Self-hostable', tela: TELA_SELFHOST, them: 'Data Center only, and it reaches end of life on March 28, 2029' },
      { feature: 'Ask your docs (AI)', tela: TELA_ASK, them: 'Rovo — metered in credits' },
      { feature: 'Agents read & write (MCP)', tela: TELA_MCP, them: 'Rovo MCP server, Confluence Cloud only' },
      { feature: 'Generate docs from your code', tela: TELA_ATLAS, them: 'No' },
      {
        feature: 'Knowing what has gone stale',
        tela: 'Every page shows its age, who or what last wrote it, and any same-space page that contradicts it',
        them: 'Page history; staying current is a matter of team discipline',
      },
    ],
    sections: [
      {
        heading: 'Can you still self-host Confluence?',
        html: "<p>Not for long. Confluence Server reached end of support on February 15, 2024. Data Center, the remaining self-hosted edition, stopped taking new customers on March 30, 2026; existing customers can buy new licenses and apps until March 30, 2028; and on March 28, 2029 it reaches end of life, when licenses expire and instances become read-only. Atlassian's answer for regulated teams is Government Cloud or Isolated Cloud, both still hosted by Atlassian.</p>\n<p>If your docs have to stay on your own servers, the options are open-source wikis: tela (AGPL), <a href=\"/compare/xwiki/\">XWiki</a> (LGPL), <a href=\"/compare/bookstack/\">BookStack</a> (MIT), <a href=\"/compare/docmost/\">Docmost</a> (AGPL, open core) or <a href=\"/compare/outline/\">Outline</a> (source-available). The <a href=\"/alternatives/confluence/\">list of Confluence alternatives</a> compares them.</p>",
      },
    ],
    whySwitch: [
      'It stays current by itself — Atlas regenerates from the code and flags drift; the usual reason Confluence spaces rot is that nobody updates them.',
      'Rot becomes visible instead of invisible: a trust strip on every page flags stale ones, marks what an agent wrote, and links pages that contradict each other, with a Health tab per space listing them.',
      'No credit accounting just to ask your own wiki a question.',
      'Lightweight and ownable — a self-hostable wiki with plain-markdown portability, not a sprawling enterprise install.',
    ],
    mcpAnswer:
      'Yes, on Confluence Cloud: Atlassian\'s Rovo MCP server lets agents search and work with Confluence and Jira. Data Center reaches it only through a connector that still needs a Cloud plan. tela\'s MCP server is built in on every tier, self-hosted included, and unmetered.',
    whenBetter:
      'If your organization is deep in the Atlassian stack — Jira workflows, enterprise SSO and governance, thousand-user scale — Confluence\'s integration depth and existing investment are real reasons to stay. tela documents from Jira; it does not drive Jira.',
    source: 'Atlassian\'s Ascend announcement (Data Center timeline), the Server end-of-support post, Confluence pricing and the Rovo MCP docs (verified December 2026).',
    faqs: [
      {
        q: 'Is Confluence Data Center being discontinued?',
        a: 'Yes. Atlassian stopped selling Data Center to new customers on March 30, 2026, stops selling new licenses and apps to existing customers on March 30, 2028, and ends it on March 28, 2029, when instances become read-only. Confluence Server already ended in February 2024.',
      },
      {
        q: 'Is there an open-source Confluence alternative I can self-host?',
        a: 'Yes, several. tela (AGPL) adds AI answers, an MCP server and docs generated from code; XWiki (LGPL) is the closest in enterprise depth; BookStack (MIT) is the simplest to run; Docmost (AGPL, open core) is the closest in editing feel.',
      },
    ],
    updated: 'December 20, 2026',
    related: ['bookstack', 'outline', 'xwiki', 'notion', 'mediawiki', 'gitbook'],
  },
  {
    slug: 'outline',
    name: 'Outline',
    seoTitle: 'Outline alternative: fully open source (AGPL), free | tela',
    metaDescription:
      'Outline is source-available (BSL 1.1). tela is AGPL open source, free to self-host or try on a free cloud tier, with cited AI answers, a built-in MCP server and Atlas.',
    heading: 'tela vs Outline — the AI-native, fully open-source option',
    lead: 'Outline is genuinely good and the closest comparison: a polished, self-hostable team wiki with real-time editing and an official MCP server. The differences are license, pricing and what the AI does. Outline is BSL 1.1 (source-available, not OSI open source), has no free cloud plan, and keeps its AI answers on Business plans; tela is AGPL with a free cloud tier, cited answers in the free core, Atlas to generate docs from your code, a two-way file sync, and presentations and spreadsheets as page types.',
    rows: [
      { feature: 'License', tela: TELA_LICENSE_CORE, them: 'BSL 1.1: source-available, not OSI open source' },
      { feature: 'Self-hostable', tela: TELA_SELFHOST, them: 'Yes, a free Community Edition with limited features; no free cloud plan' },
      { feature: 'Storage', tela: TELA_STORAGE, them: 'ProseMirror JSON in Postgres; markdown is import and export' },
      { feature: 'Ask your docs (AI)', tela: TELA_ASK, them: 'AI answers on Business plans, cloud or self-hosted' },
      { feature: 'Agents read & write (MCP)', tela: TELA_MCP, them: 'Official server that reads and writes, cloud and self-hosted' },
      { feature: 'Generate docs from your code', tela: TELA_ATLAS, them: 'No' },
      { feature: 'Sync to a folder on your disk', tela: TELA_SYNC, them: 'API and export' },
    ],
    whySwitch: [
      'Atlas generates a cited wiki from your code and audits its own coverage; Outline answers questions about what you wrote but writes nothing from your repos.',
      'Answers that cite your pages are in tela\'s free core; Outline keeps AI answers on its Business plans.',
      'A cleaner open-source story: AGPL (real OSI open source) versus BSL\'s source-available restrictions. tela is open core too, but what it licenses is company governance (SSO, audit), not the product.',
      'Markdown is canonical and mounts as a folder of .md files that syncs both ways, and a presentation and a spreadsheet are page types, still plain markdown you can diff.',
      'A free cloud tier to evaluate, plus self-host whenever you want.',
    ],
    mcpAnswer:
      'Yes. Outline has an official MCP server that searches, reads, creates and edits documents with OAuth or an API key, and its docs cover self-hosted setup. tela\'s built-in MCP server does the same over markdown pages, on the free cloud tier and the free self-hosted core.',
    whenBetter: 'Outline is a mature, beautifully polished wiki with a strong community, real-time editing and an official MCP server. If you want a great self-hosted wiki today and do not need docs generated from your code or AI answers outside a paid plan, Outline is an excellent, stable choice.',
    source: 'Outline pricing, the BSL 1.1 LICENSE, the MCP guide and the open-source server code (verified December 2026).',
    updated: 'December 20, 2026',
    related: ['docmost', 'bookstack', 'wikijs', 'notion', 'gitbook'],
  },
  {
    slug: 'gitbook',
    name: 'GitBook',
    seoTitle: 'Open-source GitBook alternative: free and self-hosted | tela',
    metaDescription:
      'An open-source GitBook alternative you can self-host free for any number of users: a markdown team wiki with cited AI answers, agents over MCP and docs from your repo.',
    heading: 'The open-source, self-hosted GitBook alternative',
    lead: 'GitBook is polished for public product docs, but the platform is hosted SaaS you cannot run yourself, team editing is billed per site and per user, and its Git Sync only mirrors markdown you already wrote. tela is an open-source (AGPL) team wiki you can self-host for free or use on a free cloud tier: markdown-native, built for internal team knowledge, and able to generate a cited wiki from your actual source code.',
    rows: [
      { feature: 'License', tela: TELA_LICENSE, them: 'Proprietary platform; only the renderer for published sites is open source (GPLv3)' },
      { feature: 'Self-hostable', tela: TELA_SELFHOST, them: 'No: the editor and Git Sync are cloud only. The renderer can be self-hosted, unsupported' },
      { feature: 'Free to use', tela: 'Self-host the whole core free with no user cap; the free cloud tier is for one person', them: 'Free plan for individuals; each site and each editor is billed on paid plans' },
      { feature: 'Ask your docs (AI)', tela: TELA_ASK, them: 'GitBook Agent and AI answers: capped on the free plan, included on paid site plans' },
      { feature: 'Agents read & write (MCP)', tela: TELA_MCP, them: 'MCP, but read-only (published docs)' },
      { feature: 'Generate docs from your code', tela: TELA_ATLAS, them: 'No: Git Sync mirrors markdown you wrote, and GitBook Agent suggests edits to existing pages' },
      { feature: 'Publishing to the web', tela: TELA_PUBLIC, them: 'Its whole purpose, and better at it: branded, versioned, multi-version docs sites' },
      { feature: 'What a page can be', tela: TELA_PAGETYPES, them: 'Documentation pages' },
    ],
    sections: [
      {
        heading: 'Is GitBook open source? Can you self-host it?',
        html: `<p>Not the product you use today. The original GitBook was an open-source command-line tool that built static books from markdown; it is deprecated and no longer developed, and its community fork <a href="https://github.com/honkit/honkit" rel="noopener">HonKit</a> (Apache-2.0) is what to reach for if you want that old format.</p>
<p>Today's GitBook is a hosted platform. Its <a href="https://github.com/GitbookIO/gitbook" rel="noopener">renderer for published sites</a> is open source under GPLv3, but the editor, Git Sync, AI and everything a team writes in are cloud only, and GitBook itself does not recommend self-hosting the renderer or support self-hosted copies. So if "self-hosted" means your team's docs live on your own server, GitBook does not offer that.</p>
<p>tela does: the whole wiki (editor, live collaboration, search, Ask, Atlas, the MCP server and public publishing) is AGPL-3.0 and runs from Docker on your own server. A paid Enterprise add-on covers per-org SSO and audit logs; nothing in the wiki itself is held back.</p>`,
      },
      {
        heading: 'A free GitBook alternative',
        html: `<p>GitBook's free plan is for one person. Once a second person needs to edit, you are on a paid plan priced per site plus per user.</p>
<p>tela self-hosted is free for any number of users, under the AGPL. If you would rather not run a server, the free cloud tier at <a href="/">telawiki.com</a> covers one person, and <a href="/pricing/">paid cloud plans</a> are priced per seat rather than per published site. Connecting your own agent over MCP is unmetered on every tier.</p>`,
      },
      {
        heading: 'Open-source GitBook alternatives, by what you need',
        html: `<p>"GitBook alternative" covers two different jobs, and the honest answer depends on which one you have.</p>
<ul>
<li><strong>A team wiki for internal knowledge</strong> (runbooks, decisions, onboarding, architecture): tela (AGPL), <a href="/compare/outline/">Outline</a> (source-available BSL), <a href="/compare/bookstack/">BookStack</a> (MIT) or <a href="/compare/wikijs/">Wiki.js</a> (AGPL). tela is the one that generates docs from your code and lets agents write them.</li>
<li><strong>Public docs for a product or library</strong>, kept as files in your repo: <a href="/compare/docusaurus/">Docusaurus</a> (MIT) or <a href="/compare/mkdocs/">MkDocs</a> (BSD) build a static site you host anywhere. Hosted and closer to GitBook's polish, but not open source: <a href="/compare/mintlify/">Mintlify</a>.</li>
<li><strong>The old GitBook book format</strong>: HonKit, the maintained fork of legacy GitBook.</li>
</ul>
<p>More detail in our <a href="/tela/tela-blog/1058/best-open-source-team-wiki-tools-in-2026">roundup of the best open-source team wikis</a> and on the <a href="/compare/">compare hub</a>.</p>`,
      },
      {
        heading: 'Moving from GitBook to tela',
        html: `<p>With Git Sync on, GitBook keeps your content as markdown files in a GitHub or GitLab repository. Import that folder into a tela space (folders become parent pages), or copy it into tela's <code>/dav/</code> sync folder. GitBook-specific blocks such as <code>{% hint %}</code> arrive as plain text and are worth converting to tela callouts, which are standard markdown. If what you need documented is the code itself, point Atlas at the repo and let it write the first draft.</p>`,
      },
    ],
    faqs: [
      {
        q: 'Is GitBook open source?',
        a: 'Only partly. The legacy GitBook command-line tool was open source and is now deprecated (HonKit is its maintained fork). Today only the renderer for published GitBook sites is open source, under GPLv3; the editor, Git Sync and AI features are a hosted, proprietary platform.',
      },
      {
        q: 'Can I self-host GitBook?',
        a: 'Not the editing platform: GitBook is cloud only. You can self-host its open-source renderer, but GitBook does not recommend or support it, and your team still writes in GitBook\'s cloud. tela is an open-source alternative you can self-host entirely, under AGPL-3.0.',
      },
      {
        q: 'Is there a free GitBook alternative for teams?',
        a: 'Yes. tela is free to self-host for any number of users under the AGPL, with AI search, Atlas and the MCP server included. Its free cloud tier covers one person. Docusaurus and MkDocs are free, open-source options if you want a static public docs site instead of a wiki.',
      },
    ],
    related: ['mintlify', 'docusaurus', 'mkdocs', 'outline', 'notion', 'confluence'],
    whySwitch: [
      'Atlas writes the first draft from your code; GitBook\'s Git Sync only mirrors markdown you authored by hand.',
      'Agents are full citizens: GitBook\'s MCP is read-only and exposes only published docs; tela\'s agents search and write your live wiki.',
      'Self-host under AGPL and keep portable markdown, instead of paying per published site and per editor.',
      'One place for the whole team, not just the docs team: the same space holds runbooks, meeting notes, a budget spreadsheet and a deck, and you can still flip any of it public with a no-login reader, RSS and a sitemap.',
    ],
    mcpAnswer:
      'Yes, but read-only. Every published GitBook site exposes an MCP server for searching and reading its latest published content, plus asking its AI, which draws on AI credits. Agents cannot write through it. tela\'s MCP server reads and writes your live wiki, unmetered.',
    whenBetter:
      'If your job is beautiful public-facing developer documentation (versioned API references, multi-version docs for an open-source library, a branded docs site), GitBook is excellent and hard to beat. tela is a team wiki, not a public docs-publishing platform.',
    source: 'GitBook pricing, published-docs MCP, GitBook Agent docs, and the GitbookIO/gitbook and gitbook-cli repositories (verified December 2026).',
    updated: 'December 12, 2026',
  },
  {
    slug: 'bookstack',
    name: 'BookStack',
    seoTitle: 'BookStack alternative with AI and MCP, self-hosted | tela',
    metaDescription:
      'A self-hosted BookStack alternative with AI answers and an MCP server built in. tela is open source (AGPL), keeps markdown you own, and adds live co-editing.',
    heading: 'The AI-native, open-source BookStack alternative',
    lead: 'BookStack is a rock-solid, MIT-licensed self-hosted wiki — and if you just need shelves, books, and pages, it is a great free choice. But it has no built-in AI, no official MCP server, stores content as HTML rather than markdown, and will not generate docs from your code. tela adds all four, plus real-time co-editing and a two-way sync that puts the same pages on your disk as .md files.',
    rows: [
      { feature: 'License', tela: TELA_LICENSE, them: 'Open source (MIT)' },
      { feature: 'Storage', tela: TELA_STORAGE, them: 'HTML-primary' },
      { feature: 'Ask your docs (AI)', tela: TELA_ASK, them: 'None built in' },
      { feature: 'Agents read & write (MCP)', tela: TELA_MCP, them: 'No official server (community only)' },
      { feature: 'Generate docs from your code', tela: TELA_ATLAS, them: 'No' },
      { feature: 'Live collaboration', tela: TELA_COLLAB, them: 'No real-time co-editing' },
      { feature: 'Sync to a folder on your disk', tela: TELA_SYNC, them: 'API and export' },
    ],
    whySwitch: [
      'Ask your docs, do not just keyword-search them — semantic answers that cite the page they came from, over your pages and your attached PDFs alike.',
      'Agents are first-class via a built-in MCP server; BookStack has only community API wrappers.',
      'Atlas turns a repo into a cited wiki; BookStack content is entirely hand-authored.',
      'Your content is markdown you can keep locally — mount the wiki as a folder of .md files and edit it in whatever editor you already use.',
    ],
    mcpAnswer:
      'Not an official one. An MCP server has been requested on BookStack\'s issue tracker, and community projects wrap its REST API. tela\'s MCP server is built in: agents search, read and write the wiki, scoped per token.',
    whenBetter:
      'BookStack is more mature, dead-simple to run, genuinely zero-cost, and MIT-licensed with no copyleft to reason about. For a no-frills, permissively-licensed documentation wiki with no AI ambitions, it is a fantastic, lighter choice.',
    source: 'BookStack docs + content-storage model (verified 2026).',
    related: ['wikijs', 'outline', 'docmost', 'dokuwiki', 'gitbook'],
  },
  {
    slug: 'docmost',
    name: 'Docmost',
    seoTitle: 'Docmost alternative: markdown-native, no Enterprise gate | tela',
    metaDescription: 'A Docmost alternative where AI answers and the MCP server are in the free open-source core, not a paid license. Pages stay canonical markdown, not ProseMirror JSON.',
    heading: 'The markdown-native, self-hosted Docmost alternative',
    lead: 'Docmost is the closest tool to tela here: both are AGPL, both self-host, both do live collaboration, both ship an MCP server, and both are open core with paid tiers. So the question is not which one has a licence wall; it is where each one puts it. Docmost gates the AI, the MCP server, SSO and page-level permissions behind its Business and Enterprise licenses; tela gates per-org SSO and audit logs and leaves the AI, the agents and Atlas in the free core. And Docmost stores ProseMirror JSON where tela stores markdown.',
    rows: [
      { feature: 'License', tela: TELA_LICENSE_CORE, them: 'AGPL core plus a commercial module for Business and Enterprise' },
      { feature: 'What sits behind the licence wall', tela: 'Per-org SSO and audit logs: the company layer', them: 'The AI, the MCP server, SSO and page-level permissions' },
      { feature: 'Storage', tela: TELA_STORAGE, them: 'ProseMirror JSON (markdown is import and export)' },
      { feature: 'Ask your docs (AI)', tela: TELA_ASK, them: 'Built in, with a Business or Enterprise license' },
      { feature: 'Agents read & write (MCP)', tela: TELA_MCP, them: 'First-party MCP, with a Business or Enterprise license' },
      { feature: 'Generate docs from your code', tela: TELA_ATLAS, them: 'No' },
      { feature: 'What a page can be', tela: TELA_PAGETYPES, them: 'Documents' },
    ],
    whySwitch: [
      'Markdown is the source of truth — grep it, diff it, sync it to a folder, own it forever; Docmost stores ProseMirror JSON with markdown only as import/export.',
      'Both projects are open core; the difference is what each one sells. tela\'s free core keeps Ask, semantic search, the MCP server and Atlas, and licenses the company layer — per-org SSO and audit logs.',
      'Atlas closes the loop Docmost does not — a cited wiki generated from your repo and Jira, scored against the code\'s real surface for what is still undocumented.',
    ],
    mcpAnswer:
      'Yes, a first-party server at /mcp, but it needs a Business or Enterprise license. tela\'s MCP server is in its free AGPL core, on every tier.',
    whenBetter:
      'Docmost is mature and well-rounded with a clear paid-support path — a polished block editor, a Confluence importer, SSO/SCIM, and audit logs. If you want a Notion-style block editor, a turnkey Confluence migration, or a vendor to buy a support contract from today, it is a strong pick.',
    source: 'docmost.com pricing, AI and MCP docs; the docmost/docmost repository (verified December 2026).',
    updated: 'December 20, 2026',
    related: ['outline', 'bookstack', 'confluence', 'notion'],
  },
  {
    slug: 'slab',
    name: 'Slab',
    seoTitle: 'Slab alternative: open source and self-hosted | tela',
    metaDescription:
      'Slab is cloud only. tela is an open-source (AGPL) team wiki you can self-host free: markdown you own, cited answers over your docs, and an MCP server agents can write through.',
    heading: 'The self-hosted, open-source Slab alternative',
    lead: 'Slab is a clean, well-designed team knowledge base — but it is proprietary, cloud-only SaaS with no self-hosting, content lives in a proprietary rich-text format, and its AI "Ask" is gated to a higher plan. tela gives you the same organized team wiki — self-hostable, markdown-native, with AI and agents built in.',
    rows: [
      { feature: 'License', tela: TELA_LICENSE, them: 'Proprietary SaaS' },
      { feature: 'Self-hostable', tela: TELA_SELFHOST, them: 'No — cloud only' },
      { feature: 'Storage', tela: TELA_STORAGE, them: 'Proprietary rich-text "Posts"' },
      { feature: 'Ask your docs (AI)', tela: TELA_ASK, them: 'AI "Ask" — on a higher plan' },
      { feature: 'Agents read & write (MCP)', tela: TELA_MCP, them: 'A beta MCP endpoint is live, but not documented yet' },
      { feature: 'Generate docs from your code', tela: TELA_ATLAS, them: 'No' },
      { feature: 'Sync to a folder on your disk', tela: TELA_SYNC, them: 'Your posts live in Slab; the way out is an export' },
    ],
    whySwitch: [
      'Own your knowledge base and your data — self-host under AGPL; Slab is cloud-only.',
      'Markdown you can export, version and sync: mount the wiki as a folder of .md files and it stays reconciled in both directions.',
      'Atlas generates a cited wiki from your sources; Slab\'s repo integration only mirrors existing markdown.',
    ],
    mcpAnswer:
      'Slab runs a beta MCP endpoint, but it is not documented yet, so what it can do and which plans get it are unclear. tela\'s MCP server is documented, built in, reads and writes, and works on every tier.',
    whenBetter:
      'Slab\'s editing experience and integration breadth are strong — a refined writing UI and a unified search that federates across Slack, Drive, GitHub, Linear, Jira and more. For a fully-managed, no-ops SaaS that ties a stack of existing tools together, Slab is a polished choice.',
    source: 'slab.com pricing and features; the mcp.slab.com OAuth metadata (verified December 2026).',
    updated: 'December 20, 2026',
    related: ['slite', 'nuclino', 'notion', 'confluence'],
  },
  {
    slug: 'wikijs',
    name: 'Wiki.js',
    seoTitle: 'Wiki.js alternative with AI answers and docs from code | tela',
    metaDescription: 'Wiki.js 3 added live editing and MCP, but keeps AI out by design. tela is also AGPL and self-hosted, and adds cited AI answers, docs generated from your code, and sheets and decks.',
    heading: 'The open-source Wiki.js alternative that writes its own docs',
    lead: 'Wiki.js is a deservedly popular self-hosted wiki: AGPL, markdown-native, free to run, with a Git module that keeps your content in a repo. Version 3, released in November 2026, added real-time co-editing and a built-in MCP server. What it leaves out on purpose is AI: there is none inside the wiki, and nothing writes docs from your code. tela keeps the same ownership and adds that layer: answers over your docs that cite their sources, and Atlas generating a coverage-checked wiki from your repos.',
    rows: [
      { feature: 'License', tela: TELA_LICENSE, them: 'Open source (AGPL-3.0)' },
      { feature: 'Ask your docs (AI)', tela: TELA_ASK, them: 'None, by design: Wiki.js 3 keeps AI out of the wiki' },
      { feature: 'Agents read & write (MCP)', tela: TELA_MCP, them: 'Built into 3.x, off by default; reads, and writes when a token allows it' },
      { feature: 'Generate docs from your code', tela: TELA_ATLAS, them: 'No: the Git module syncs content you wrote' },
      { feature: 'Live collaboration', tela: TELA_COLLAB, them: 'Yes in 3.x (released November 2026); not in 2.x' },
      { feature: 'What a page can be', tela: TELA_PAGETYPES, them: 'Pages in markdown, AsciiDoc or its visual editor' },
      { feature: 'Publishing to the web', tela: TELA_PUBLIC, them: 'Group permissions; a wiki you can leave readable by guests' },
    ],
    whySwitch: [
      'Your docs write themselves: Atlas generates a cited wiki from a repo or Jira project and scores it against the code\'s real surface, naming what it still does not cover.',
      'Ask your docs by meaning and get answers that cite their pages; Wiki.js keeps AI out of the wiki by design.',
      'A presentation and a spreadsheet are page types, still markdown underneath, and a whole space mounts as a folder of .md files that syncs both ways.',
    ],
    mcpAnswer:
      'Yes, since Wiki.js 3.0 (November 2026): a built-in MCP server, off by default, that reads and, when a token allows it, writes, marking each agent edit. Wiki.js 2.x has none. tela has a built-in MCP server too; the difference is that tela also answers questions with citations and generates docs from your code, which Wiki.js leaves out by design.',
    whenBetter: 'Wiki.js is a mature, free AGPL wiki with a large module ecosystem, many authentication options and Git sync, and version 3 added real-time co-editing and a built-in MCP server. If you deliberately want no AI inside your wiki, Wiki.js makes that a design principle and is an excellent choice. Note that 3.x is a new rewrite, and moving to it from 2.x is an export and import.',
    source: 'js.wiki and docs.js.wiki: license, the 3.0 release post, requirements, MCP and Git sync docs (verified December 2026).',
    updated: 'December 20, 2026',
    related: ['bookstack', 'outline', 'dokuwiki', 'mediawiki', 'gitbook'],
  },
  {
    slug: 'slite',
    name: 'Slite',
    seoTitle: 'Open-source Slite alternative you can self-host | tela',
    metaDescription:
      'Slite is cloud only. tela is an open-source (AGPL) knowledge base you can self-host free, with cited AI answers and a read/write MCP server, unmetered on every tier.',
    heading: 'The self-hosted, open-source Slite alternative',
    lead: 'Slite is a polished cloud knowledge base with a genuinely good AI layer and an official MCP server, so the honest difference is not "Slite has no AI" — it is ownership and lock-in. Slite is proprietary, cloud-only, per-seat, with no permanent free tier. tela matches its AI-native posture but is open-source, self-hostable, and stores canonical markdown you own — and Atlas generates docs from your code, which Slite does not.',
    rows: [
      { feature: 'License', tela: TELA_LICENSE, them: 'Proprietary SaaS' },
      { feature: 'Self-hostable', tela: TELA_SELFHOST, them: 'No — cloud only' },
      { feature: 'Storage', tela: TELA_STORAGE, them: 'Block editor (markdown = import/export)' },
      { feature: 'Ask your docs (AI)', tela: TELA_ASK, them: 'AI "Ask" with citations (metered)' },
      { feature: 'Agents read & write (MCP)', tela: TELA_MCP, them: 'Yes — official remote MCP server' },
      { feature: 'Generate docs from your code', tela: TELA_ATLAS, them: 'No (AI detects drift across SaaS tools)' },
      { feature: 'Sync to a folder on your disk', tela: TELA_SYNC, them: 'Your docs live in Slite; the way out is an export' },
    ],
    whySwitch: [
      'No per-seat cloud bill and no lock-in — self-host under AGPL or use the free cloud tier.',
      'Own the markdown; Slite\'s content lives in its proprietary format and its cloud, while tela\'s pages mount as a folder of .md files that syncs both ways.',
      'Driving tela from your own agent costs nothing extra — the tokens are yours, so MCP use is unmetered on every tier including the free one.',
      'Atlas turns repos and Jira into a cited wiki; Slite surfaces drift but does not author from your source.',
    ],
    mcpAnswer:
      'Yes. Slite has an official remote MCP server that reads and writes, listed on every plan; its AI Ask is metered and agent use spends credits. tela\'s MCP server reads and writes on every tier, unmetered, and can be self-hosted.',
    whenBetter:
      'For a turnkey, beautifully designed hosted product with zero ops, deep Slack integration that auto-answers in channels, and an AI agent watching dozens of connected SaaS tools for documentation drift, Slite is excellent and faster to adopt.',
    source: 'slite.com/pricing + Slite changelog, official MCP (verified 2026).',
    related: ['slab', 'nuclino', 'notion', 'confluence'],
  },
  {
    slug: 'nuclino',
    name: 'Nuclino',
    seoTitle: 'Nuclino alternative: open source and self-hosted | tela',
    metaDescription:
      'Nuclino is cloud only. tela is an open-source (AGPL) team wiki you can self-host free, with markdown you own, cited AI answers and a built-in MCP server.',
    heading: 'The self-hosted, open-source Nuclino alternative',
    lead: 'Nuclino is fast and has a capable AI assistant with citations and an official MCP server, so the contrast with tela is not about AI existing — it is where your knowledge lives and how far the automation goes. Nuclino is proprietary and cloud-only, with the full assistant gated to its top tier. tela is open-source, self-hostable, stores markdown you own, and Atlas generates docs from your code.',
    rows: [
      { feature: 'License', tela: TELA_LICENSE, them: 'Proprietary SaaS' },
      { feature: 'Self-hostable', tela: TELA_SELFHOST, them: 'No — cloud only' },
      { feature: 'Storage', tela: TELA_STORAGE, them: 'Its own editor format; markdown is import/export' },
      { feature: 'Ask your docs (AI)', tela: TELA_ASK, them: '"Sidekick" — full version on the top tier' },
      { feature: 'Agents read & write (MCP)', tela: TELA_MCP, them: 'Yes — official MCP server' },
      { feature: 'Generate docs from your code', tela: TELA_ATLAS, them: 'No' },
      { feature: 'Sync to a folder on your disk', tela: TELA_SYNC, them: 'Your items live in Nuclino; the way out is an export' },
    ],
    whySwitch: [
      'Self-host and own your data — Nuclino is cloud-only with no on-prem option, and a tela space also mounts on your own disk as ordinary .md files you can open in any editor.',
      'AI is not paywalled to the top tier — semantic retrieval and Ask are in the free core, and on self-host they run on your own model.',
      'Atlas generates a cited wiki from repos and Jira; Nuclino is a manual wiki.',
    ],
    mcpAnswer:
      'Yes. Nuclino has an official MCP server that reads and writes, on all plans. tela has one too, and adds what Nuclino does not offer: self-hosting and markdown you own.',
    whenBetter:
      'Nuclino is exceptionally fast and simple, with a lovely lightweight UX, instant graph/board/canvas views, and zero setup. For a frictionless hosted team wiki where speed and minimalism matter more than self-hosting and repo-to-doc generation, it is a delightful choice.',
    source: 'nuclino.com/pricing + help docs, official MCP (verified 2026).',
    related: ['slite', 'slab', 'notion'],
  },
  {
    slug: 'coda',
    name: 'Coda',
    seoTitle: 'Self-hosted Coda (Superhuman Docs) alternative | tela',
    metaDescription:
      'Coda is now Superhuman Docs, and still cloud only. tela is an open-source (AGPL) team wiki you can self-host free, with markdown you own, cited AI answers and an MCP server.',
    heading: 'The open-source, self-hosted Coda alternative (now Superhuman Docs)',
    lead: 'Coda, renamed Superhuman Docs in July 2026, is a powerful doc-meets-app canvas: tables, formulas, Packs, an official MCP server, in-doc AI. It is also proprietary, cloud-only, billed per Doc Maker, and stores content in its own format. tela is a leaner proposition: an open-source, self-hostable, markdown-native team wiki where knowledge stays as markdown you own. If you reached for Coda to document a team and do not need its spreadsheet-database machinery, tela is the ownable alternative.',
    rows: [
      { feature: 'License', tela: TELA_LICENSE, them: 'Proprietary SaaS' },
      { feature: 'Self-hostable', tela: TELA_SELFHOST, them: 'No — cloud only' },
      { feature: 'Storage', tela: TELA_STORAGE, them: 'Proprietary block/canvas format' },
      { feature: 'Ask your docs (AI)', tela: TELA_ASK, them: 'Its assistant, Go: a limited trial on Free, included on paid plans' },
      { feature: 'Agents read & write (MCP)', tela: TELA_MCP, them: 'Official hosted server: reads and writes on paid plans, read-only and capped on Free' },
      { feature: 'Generate docs from your code', tela: TELA_ATLAS, them: 'No' },
      { feature: 'Sync to a folder on your disk', tela: TELA_SYNC, them: 'Your docs live in Superhuman Docs; the way out is an export' },
    ],
    whySwitch: [
      'Own your content as markdown — Coda locks docs into a proprietary format and its cloud, where a tela page is a text file you can grep, diff and keep a local copy of.',
      'Open-source and self-hostable under AGPL, no per-Doc-Maker bill.',
      'Working the wiki from your own agent is unmetered on every tier, because it runs on your model and your tokens — no credit balance to watch.',
      'Atlas generates docs from code; Coda has no repo ingestion.',
    ],
    mcpAnswer:
      'Yes. Superhuman Docs (formerly Coda) has an official hosted MCP server that reads and writes docs and tables on paid plans; the free plan gets read-only access capped at 30 requests a week. tela\'s built-in MCP server reads and writes on every tier, self-hosted included, and is unmetered.',
    whenBetter:
      'Coda\'s superpower is being a doc and a relational app at once — tables, formulas, buttons, and Packs that integrate dozens of services. If you want to build interactive workflows or lightweight internal tools rather than write and read documentation, Coda is in a more capable class for that job.',
    source: 'blog.superhuman.com (the Coda to Superhuman Docs rename), superhuman.com/plans and the Superhuman Docs MCP page (verified December 2026).',
    updated: 'December 20, 2026',
    faqs: [
      {
        q: 'What happened to Coda?',
        a: 'Coda was renamed Superhuman Docs in July 2026, after its parent company Grammarly renamed itself Superhuman. The product and Maker billing carried over; the app now lives at docs.superhuman.com, and old Coda links redirect.',
      },
      {
        q: 'Is there a self-hosted Coda alternative?',
        a: 'For team docs, yes: tela is an open-source wiki you can self-host free, with spreadsheets as a page type. Nothing self-hosted fully replaces Coda\'s Packs and buttons; for that kind of doc-as-app, Notion is the closest hosted option.',
      },
    ],
    related: ['notion', 'affine', 'appflowy'],
  },
  {
    slug: 'mediawiki',
    name: 'MediaWiki',
    seoTitle: 'MediaWiki alternative: markdown, live editing, AI | tela',
    metaDescription:
      'A modern MediaWiki alternative for team wikis: markdown instead of wikitext, real-time co-editing, cited AI answers and an MCP server. Open source (AGPL), easy to self-host.',
    heading: 'The modern, markdown-native MediaWiki alternative',
    lead: 'MediaWiki is the engine behind Wikipedia — GPL, infinitely extensible, unmatched at encyclopedic public-scale wikis. For a team wiki it is a heavy lift: it uses wikitext rather than markdown, carries a steep learning curve, ships no built-in AI, and has no MCP server in core. tela keeps what is good — open-source, self-hostable, your data on your server — and drops the friction.',
    rows: [
      { feature: 'License', tela: TELA_LICENSE, them: 'Open source (GPL-2.0+)' },
      { feature: 'Markup', tela: 'Canonical markdown', them: 'Wikitext (not markdown)' },
      { feature: 'Ask your docs (AI)', tela: TELA_ASK, them: 'None in core (extensions only)' },
      { feature: 'Agents read & write (MCP)', tela: TELA_MCP, them: 'No core server (community wrappers)' },
      { feature: 'Generate docs from your code', tela: TELA_ATLAS, them: 'No' },
      { feature: 'Live collaboration', tela: TELA_COLLAB, them: 'Edit-and-save with conflict resolution, not co-editing' },
      { feature: 'Ops', tela: 'Lightweight modern stack', them: 'Heavyweight (Wikipedia-scale)' },
    ],
    whySwitch: [
      'Markdown, not wikitext — no template or parser-function learning curve, and the same pages mount as .md files on your disk.',
      'AI- and agent-native out of the box; MediaWiki needs bolt-on extensions and has no MCP in core.',
      'Two people can write the same page at the same time, and a presentation or a spreadsheet is just another page.',
      'Atlas generates docs from code, and the stack is far lighter to run.',
    ],
    mcpAnswer:
      'Not in core. The main option is a third-party MediaWiki MCP server from Professional Wiki that reads and writes. tela\'s MCP server is built in and scoped per token.',
    whenBetter:
      'For a massive, public, multilingual encyclopedia — thousands of contributors, deep template and transclusion systems, structured data via Semantic MediaWiki, and a vast extension ecosystem refined over two decades — MediaWiki is the proven, purpose-built engine, and nothing else matches it at that scale.',
    source: 'mediawiki.org — install requirements + copyright (verified 2026).',
    related: ['wikijs', 'dokuwiki', 'xwiki', 'confluence'],
  },
  {
    slug: 'obsidian',
    name: 'Obsidian',
    seoTitle: 'Self-hosted Obsidian alternative for teams, open source | tela',
    metaDescription:
      'Like Obsidian, but for a whole team: your vault stays a folder of .md files that syncs both ways, plus live co-editing, roles, cited AI answers and an MCP server. Self-host free.',
    heading: 'The open-source, self-hosted Obsidian alternative built for teams',
    lead: 'Obsidian is a beloved local-first markdown app — your notes are plain files you own, with an unrivaled plugin ecosystem and graph view. But it is built for one person: closed-source, no real-time multiplayer, no built-in AI or MCP, and Obsidian Publish is a hosted service you cannot self-host. tela does not ask you to give up the folder. It exposes every space as a WebDAV tree, so you can mount it — or bisync it with rclone — and keep working in Obsidian against the very same .md files your team edits in the browser.',
    rows: [
      { feature: 'Your files stay yours', tela: TELA_SYNC, them: 'Plain .md files in a folder on your disk — the original of this idea' },
      { feature: 'License', tela: TELA_LICENSE, them: 'Proprietary / closed-source' },
      { feature: 'Self-hostable', tela: TELA_SELFHOST, them: 'Local app; Publish is hosted, not self-hostable' },
      { feature: 'Real-time collaboration', tela: TELA_COLLAB, them: 'No — single-user; async vault sync' },
      { feature: 'Team controls', tela: TELA_TEAM, them: 'No — single-user product' },
      { feature: 'Ask your docs (AI) & MCP', tela: TELA_ASK, them: 'None official (community plugins)' },
      { feature: 'Publishing to the web', tela: TELA_PUBLIC, them: 'Obsidian Publish — a paid hosted service' },
      { feature: 'Generate docs from your code', tela: TELA_ATLAS, them: 'No' },
    ],
    whySwitch: [
      'You do not have to leave the folder behind. Mount your tela spaces as a vault of .md files — any WebDAV client will do, and rclone bisync merges both directions server-side — so your local editor and your team\'s browser are working on the same files, not on a copy.',
      'Real-time multiplayer with organizations, groups and per-space roles; Obsidian is single-player with async vault sync.',
      'Open-source and self-hostable — including the published surface: flipping a space public gives you a no-login reader with RSS and a sitemap, where Obsidian Publish is a paid hosted service you cannot run yourself.',
      'AI and agents are built in, not assembled from community plugins of varying license and maintenance — and Atlas generates a cited wiki from your repos and Jira.',
    ],
    mcpAnswer:
      'Not an official one. Community plugins and servers expose a vault over MCP, and Obsidian shipped an official command-line tool in 2026. tela\'s MCP server is built in and official: agents search, read and write the shared team wiki, scoped per token.',
    whenBetter:
      'For a single user\'s personal knowledge base, Obsidian is hard to beat: local-first and offline by default, an enormous plugin library, the graph view, canvas, and total control over a folder of files on your disk with no server in the loop at all. tela\'s sync is a network mount, not an offline-first local app — lose the connection and you are working on a cache. For solo PKM or a personal digital garden, stay with Obsidian.',
    source: 'obsidian.md — pricing + license (verified 2026).',
    related: ['logseq', 'notion', 'outline', 'github-wiki'],
  },
  {
    slug: 'docusaurus',
    name: 'Docusaurus',
    seoTitle: 'Docusaurus alternative with no build step | tela',
    metaDescription:
      'A Docusaurus alternative for internal docs: pages publish on save with no build or deploy, anyone edits in the browser, and agents read and write them over MCP.',
    heading: 'The Docusaurus alternative with no build pipeline',
    lead: 'Docusaurus is an excellent static site generator for public developer docs — MIT-licensed, versioned, React all the way down. It is also a repo: every page is a markdown file, every edit needs a build and a deploy, there is no official editing UI, no search in the box, and no official MCP server. tela is the other shape — a wiki where saving publishes, anyone on the team can write, and Atlas drafts the pages from your code.',
    rows: [
      { feature: 'Publishing', tela: 'Save — the page is live', them: 'Build + deploy pipeline (CI → Pages, Netlify, Vercel…)' },
      { feature: 'Who can edit', tela: 'Anyone — a WYSIWYG markdown editor in the browser', them: 'Markdown files in a git repo; no official editing UI' },
      { feature: 'Search & AI answers', tela: TELA_ASK, them: 'Algolia DocSearch (and its Ask AI) — a third-party index; nothing built in' },
      { feature: 'Agents read & write (MCP)', tela: TELA_MCP, them: 'No official server (community plugins only)' },
      { feature: 'Generate docs from your code', tela: TELA_ATLAS, them: 'No — it renders the markdown you already wrote' },
      { feature: 'Keeping the files on disk', tela: TELA_SYNC, them: 'They already are — a docs/ folder in your repo' },
      { feature: 'Publishing to the web', tela: TELA_PUBLIC, them: 'Its whole purpose — and better at it: versioning, i18n, MDX and React components' },
    ],
    whySwitch: [
      'Nothing stands between writing and published — tela saves the page live; in Docusaurus every edit is a rebuild and a redeploy.',
      'The people who know the answer can write it down, in a browser, without a pull request against a repo.',
      'You do not have to give up the files to get the browser: mount a tela space as a folder of .md files and keep editing it from your editor, in the same two-way sync your teammates are writing through.',
      'Atlas drafts pages from your repos and Jira, and a built-in MCP server lets agents keep writing them — where a static site generator will render whatever an agent commits but can neither tell it what already exists nor let it fix a page in place.',
    ],
    mcpAnswer:
      'No official one. Docusaurus renders markdown you keep in git, so agents usually edit the repo files and you rebuild; community plugins exist. tela has a built-in MCP server, so agents search, read and write pages directly, with no checkout or deploy.',
    whenBetter:
      'For a public, versioned documentation site, Docusaurus is the better tool: docs versioning and i18n out of the box, MDX with React components, free hosting on GitHub Pages, and a large plugin ecosystem. Keeping docs in the repo also means they are reviewed in the same pull request as the code they describe — a discipline a wiki does not give you. tela is for internal team knowledge, not for shipping a branded docs site.',
    source: 'docusaurus.io: deployment, search and the 3.9/3.10 release notes; MIT license on meta/docusaurus (verified December 2026).',
    updated: 'September 9, 2026',
    related: ['gitbook', 'mkdocs', 'mintlify', 'backstage-techdocs'],
  },
  {
    slug: 'mkdocs',
    name: 'MkDocs',
    seoTitle: 'MkDocs and Material alternative with no build step | tela',
    metaDescription:
      'Material for MkDocs is in maintenance mode. tela is an alternative for team docs: no build or deploy, browser editing, cited AI answers, and agents writing over MCP.',
    heading: 'The MkDocs alternative that needs no build step',
    lead: 'MkDocs — in practice Material for MkDocs — is the standard way to turn a docs/ folder into a documentation site, and it is very good at it. It is also markdown in a repo, with a build and a deploy behind every change, client-side keyword search, and no official MCP server. In November 2025 Material announced it was entering maintenance mode, with new development moving to a successor project. tela is a wiki instead: save and it is live, anyone can edit, and agents read and write it.',
    rows: [
      { feature: 'Publishing', tela: 'Save — the page is live', them: 'mkdocs build + deploy (gh-deploy, Read the Docs, CI)' },
      { feature: 'Who can edit', tela: 'Anyone — a WYSIWYG markdown editor in the browser', them: 'Markdown files in a git repo; no official editing UI' },
      { feature: 'Search & AI answers', tela: TELA_ASK, them: 'Client-side keyword search (lunr); no AI answers documented' },
      { feature: 'Agents read & write (MCP)', tela: TELA_MCP, them: 'No official server (community plugins only)' },
      { feature: 'Generate docs from your code', tela: TELA_ATLAS, them: 'No — renders markdown you wrote (mkdocstrings pulls API reference from docstrings)' },
      { feature: 'Keeping the files on disk', tela: TELA_SYNC, them: 'They already are — a docs/ folder in your repo' },
      { feature: 'Roadmap', tela: 'Actively developed', them: 'MkDocs has had no release since August 2024; Material for MkDocs is in maintenance mode and reaches end of life on May 5, 2027, with features moving to its successor, Zensical' },
    ],
    whySwitch: [
      'No build, no deploy, no CI job — a page is live the moment you save it.',
      'Ask your docs a question and get an answer with citations, instead of client-side keyword search — and it searches attached PDFs too, not only the pages.',
      'You keep the folder either way: mount a tela space over WebDAV and your docs are still .md files you can edit in the editor you already use.',
      'Agents are first-class through a built-in MCP server, and Atlas drafts pages straight from your repos.',
    ],
    mcpAnswer:
      'No official one, for MkDocs, Material for MkDocs or its successor Zensical. Agents can edit the markdown in your repo, then you rebuild and deploy. tela\'s built-in MCP server lets agents search, read and write pages that are live on save.',
    whenBetter:
      'Material for MkDocs is beautiful, Python-native, trivial to run, and — since 9.7.0 folded every previously sponsor-only feature into the free MIT release — more capable at zero cost than it has ever been. For a static, offline-capable docs site built from a docs/ folder, with mkdocstrings pulling API reference out of your docstrings, it is still a great choice, and MkDocs core is maintained separately.',
    source: 'mkdocs.org deployment docs and release history; squidfunk.github.io/mkdocs-material: search setup, MIT license, the 2025-11-11 maintenance-mode announcement and the end-of-life notice; zensical.org (verified December 2026).',
    updated: 'December 20, 2026',
    related: ['gitbook', 'docusaurus', 'mintlify', 'backstage-techdocs'],
  },
  {
    slug: 'backstage-techdocs',
    name: 'Backstage TechDocs',
    seoTitle: 'Backstage TechDocs alternative: docs from your code | tela',
    metaDescription:
      'A Backstage TechDocs alternative with no CI job or object store. Anyone edits in the browser, answers cite your pages, and Atlas writes a coverage-checked wiki from your repos.',
    heading: 'tela vs Backstage TechDocs — generating docs, not just building them',
    lead: 'TechDocs is the docs-like-code standard for platform teams: markdown beside your code, built by CI, attached to the component that owns it in the Backstage catalog. That ownership model is genuinely good, and tela does not replace a service catalog. What TechDocs does not do is write anything: it builds markdown a human already wrote, has no AI answer layer in core, and its official MCP actions cover the catalog, scaffolder and search, with only read-only site metadata for TechDocs. tela is the other half of the problem.',
    rows: [
      { feature: 'Where the docs come from', tela: TELA_ATLAS, them: 'Builds and hosts the markdown you wrote' },
      { feature: 'Who can edit', tela: 'Anyone — a WYSIWYG markdown editor in the browser', them: 'Markdown in each repo; "Edit this page" links back out to the repo' },
      { feature: 'Ask your docs (AI)', tela: TELA_ASK, them: 'None in core — Lunr, Postgres or Elasticsearch search' },
      { feature: 'Agents read & write (MCP)', tela: TELA_MCP, them: 'Experimental MCP actions for catalog, scaffolder and search, plus read-only TechDocs metadata; no page content' },
      { feature: 'Ownership & discovery', tela: 'Spaces, backlinks, related pages, semantic search', them: 'Stronger — docs hang off a catalog entity and inherit its owner' },
      { feature: 'Coverage', tela: 'Atlas scores generated pages against the code\'s real surface — routes, flags, env vars, models — and names what is still undocumented', them: 'No coverage measure; a page exists or it does not' },
      { feature: 'To run it', tela: 'A docker-compose stack, or the free cloud tier', them: 'A Backstage monorepo you own, a CI job per repo, plus S3/GCS for output' },
    ],
    whySwitch: [
      'Atlas writes the first draft from the repo and flags what is not covered; TechDocs only builds pages somebody already wrote.',
      'Undocumented surface becomes a number instead of a hunch — Atlas audits generated pages against an inventory of the code\'s routes, flags, env vars and models, and lists the gaps.',
      'Answers with citations over the whole wiki, instead of Lunr or an Elasticsearch cluster you operate yourself.',
      'Non-engineers can contribute — editing is a browser, not a pull request into each service repo — while engineers who want the files can still mount the space as a folder of .md.',
    ],
    mcpAnswer:
      'Partly. Backstage\'s MCP actions backend, still experimental, exposes catalog, scaffolder and search actions plus one read-only action for TechDocs site metadata; agents cannot read or write doc pages through it. tela\'s built-in MCP server reads and writes the wiki itself.',
    whenBetter:
      'If you already run Backstage, TechDocs is the right home for service documentation, and tela does not try to replace the software catalog. Docs living in the repo means they are versioned with the code, reviewed in the same pull request, and inherit an owner — so a stale or unowned doc shows up as a catalog problem rather than going quietly unnoticed. That coupling is precisely what a standalone wiki gives up.',
    source: 'backstage.io: TechDocs architecture and FAQ, search engines, the MCP actions backend; Apache-2.0, CNCF incubating (verified December 2026).',
    related: ['mkdocs', 'docusaurus', 'github-wiki'],
    updated: 'December 20, 2026',
  },
  {
    slug: 'mintlify',
    name: 'Mintlify',
    seoTitle: 'Open-source, self-hosted Mintlify alternative | tela',
    metaDescription:
      'Mintlify self-hosting is Enterprise only. tela is open source (AGPL) and free to self-host, with unmetered AI answers, a read/write MCP server and docs drafted from your code.',
    heading: 'The open-source Mintlify alternative for docs you own',
    lead: 'Mintlify is a genuinely strong AI documentation platform — a real browser editor with live cursors, an assistant that cites its sources, automatic llms.txt, and an admin MCP that lets agents edit your pages. So the honest contrast is not "they have no AI". It is ownership and purpose: Mintlify is proprietary, self-hosting starts at Enterprise as a scoped engagement with their team, its AI is billed from a credit balance, and what it produces is a public docs site. tela is AGPL, self-hostable for free, and is the internal wiki your team works in.',
    rows: [
      { feature: 'License', tela: TELA_LICENSE, them: 'Proprietary SaaS' },
      { feature: 'Self-hostable', tela: TELA_SELFHOST, them: 'Enterprise only — a scoped deployment with their account team' },
      { feature: 'Ask your docs (AI)', tela: TELA_ASK, them: 'Assistant with citations — Pro and above, billed in credits' },
      { feature: 'Agents read & write (MCP)', tela: TELA_MCP, them: 'Admin MCP writes; the docs MCP your readers get is read-only' },
      { feature: 'What agent use costs', tela: TELA_UNMETERED, them: 'The assistant and the agent draw on a shared credit balance' },
      { feature: 'Generate docs from your code', tela: TELA_ATLAS, them: 'Agent drafts pull requests from repos and PRs (Pro and above)' },
      { feature: 'Built for', tela: 'An internal team wiki', them: 'Public, branded product documentation' },
    ],
    whySwitch: [
      'Self-host for free under AGPL — Mintlify self-hosting begins at Enterprise and runs through their account team.',
      'Asking your own docs a question is not metered; Mintlify draws the assistant and the agent from a shared credit balance. Driving tela from your own agent over MCP costs nothing at all, because it runs on your tokens.',
      'Atlas does not stop at a draft: it audits what it wrote against an inventory of the code\'s real surface — routes, flags, env vars, models — and reports the fraction still undocumented.',
      'It is a wiki for the whole team’s knowledge, not a publishing pipeline for a customer-facing docs site — runbooks, meeting notes, a budget spreadsheet and a deck live in the same space, and any space can still be published to the open web.',
    ],
    mcpAnswer:
      'Two. A read-only docs MCP server lets your readers\' agents search your published docs on every plan, and a separate admin MCP server edits pages and navigation and opens pull requests after an interactive login. tela\'s single built-in server reads and writes, and it is open source and self-hostable.',
    whenBetter:
      'For public product and API documentation, Mintlify is excellent and ahead of tela: a polished branded docs site, OpenAPI-driven API playgrounds, preview deployments on every pull request, real-time collaborative editing with live cursors, and an AI agent that opens documentation PRs off your commits. If your job is shipping developer docs to customers rather than running an internal wiki, Mintlify is the better tool.',
    source: 'mintlify.com/docs — self-host, editor, assistant, agent and MCP pages; mintlify.com/pricing (verified 2026).',
    updated: 'September 9, 2026',
    related: ['gitbook', 'docusaurus', 'mkdocs'],
  },
  {
    slug: 'logseq',
    name: 'Logseq',
    seoTitle: 'Logseq alternative for teams, open source and self-hosted | tela',
    metaDescription:
      'A Logseq alternative built for a team: open source (AGPL), self-hosted, canonical markdown, real-time co-editing, roles, cited AI answers and a built-in MCP server.',
    heading: 'The open-source Logseq alternative built for a team',
    lead: 'Logseq is a superb personal outliner — local-first, AGPL, block references, daily journals. It is not a team wiki, and the ground beneath it has shifted: the markdown-files-on-disk version is now "Logseq OG" on maintenance-only support, while the actively developed 2.0 keeps your graph in SQLite and is still labelled beta. tela is the other shape — a shared, permissioned team wiki whose canonical format stays markdown.',
    rows: [
      { feature: 'Built for', tela: TELA_TEAM, them: 'One person’s graph' },
      { feature: 'Storage', tela: TELA_STORAGE, them: 'Markdown/Org files in "Logseq OG"; SQLite in the 2.0 DB version' },
      { feature: 'Files on your disk', tela: TELA_SYNC, them: 'Yes in "Logseq OG" (maintenance-only); the 2.0 DB version keeps the graph in SQLite' },
      { feature: 'Real-time collaboration', tela: TELA_COLLAB, them: 'RTC in the 2.0 beta — alpha, invite-only, paid' },
      { feature: 'Ask your docs (AI)', tela: TELA_ASK, them: 'None official' },
      { feature: 'Agents read & write (MCP)', tela: TELA_MCP, them: 'Built into the desktop app: local only, reads and writes pages and blocks' },
      { feature: 'Generate docs from your code', tela: TELA_ATLAS, them: 'No' },
    ],
    whySwitch: [
      'A real team surface — organizations, groups, shared spaces and per-space roles, rather than one person’s graph with sync added on.',
      'You keep files on disk without staying on the maintenance-only line: markdown is canonical server-side, and every space mounts as a folder of .md files that syncs both ways — so a local editor and a browser edit the same file.',
      'Markdown stays canonical; Logseq’s file-based line is now maintenance-only, and 2.0’s markdown export is documented as lossy.',
      'Ask your docs with citations, and let agents write pages through a built-in MCP server.',
    ],
    mcpAnswer:
      'Yes, in the desktop app: Logseq includes a local MCP server that reads and writes pages and blocks while the app is running. tela\'s MCP server is hosted with the wiki, so agents reach a shared team wiki from anywhere, scoped per token.',
    whenBetter:
      'For personal knowledge work Logseq is excellent and tela does not try to compete: an outliner where every block is addressable, block references and embeds, daily journals as the capture surface, a real query language, flashcards, PDF annotation — and, in the OG line, plain files on your own disk that any editor can open. If you are one person thinking in an outline, stay with Logseq.',
    source: 'github.com/logseq: README, 2.0.x release notes, db-version docs and the desktop MCP server source; the Logseq OG split announcement (verified December 2026).',
    related: ['obsidian', 'affine', 'notion'],
    updated: 'December 20, 2026',
  },
  {
    slug: 'github-wiki',
    name: 'GitHub Wiki',
    seoTitle: 'GitHub Wiki alternative for growing teams | tela',
    metaDescription:
      'Outgrown your GitHub Wiki? tela is an open-source (AGPL) team wiki with nested spaces, real permissions, cited search, an MCP server and docs generated from your code.',
    heading: 'The GitHub Wiki alternative for when the repo wiki runs out',
    lead: 'A repository wiki is the right first move — free, already there, and a real git repo you can clone. Teams outgrow it in predictable ways, and GitHub’s own documentation names most of them: no page hierarchy beyond a hand-written sidebar, no pull requests or review on an edit, permissions welded to the repository, a soft limit of 5,000 files, and search engines that only index a wiki if the repo has 500 or more stars and public editing is turned off. tela is where that knowledge goes next.',
    rows: [
      { feature: 'Structure', tela: 'Nested spaces and pages, backlinks, related pages', them: 'A flat page list plus a hand-maintained _Sidebar' },
      { feature: 'Permissions', tela: TELA_TEAM, them: 'Tied to the repo — public, or collaborators only' },
      { feature: 'Search', tela: TELA_ASK, them: 'Its own siloed wiki search; wikis are not in code search' },
      { feature: 'Found by search engines', tela: TELA_PUBLIC, them: 'Only for repos with 500+ stars and public editing disabled' },
      { feature: 'Agents read & write (MCP)', tela: TELA_MCP, them: 'GitHub’s official MCP server ships no wiki tools' },
      { feature: 'Generate docs from your code', tela: TELA_ATLAS, them: 'No' },
      { feature: 'Still a folder you can clone', tela: TELA_SYNC, them: 'Yes — the wiki is a git repository' },
    ],
    whySwitch: [
      'Real structure and real permissions — nested spaces, organizations and per-space roles, instead of a flat page list whose access is whatever the repo’s happens to be.',
      'Findable: ask a question and get an answer with citations, and publish a space search engines will actually index — a no-login reader with RSS and a sitemap, on any repo, at any star count.',
      'You do not lose the clone-it-locally habit: every space mounts over WebDAV as a folder of .md files and bisyncs both ways, so the local copy stays a first-class way to work.',
      'Agents write it — GitHub’s own MCP server exposes issues, pull requests and code, but no wiki tools at all.',
    ],
    mcpAnswer:
      'GitHub\'s official MCP server has no wiki tools, so an agent can only reach a wiki by cloning its git repository. tela\'s built-in MCP server lets agents search, read and write the wiki directly, scoped per token.',
    whenBetter:
      'For a small project the repo wiki is hard to argue with: nothing to host, nothing to pay for, it sits beside the code with the same access list, it renders AsciiDoc and reStructuredText as happily as markdown, and it is a git repository you can clone and edit locally with full history. If a handful of pages next to one repo is genuinely all you need, stay there.',
    source: 'GitHub Docs — About wikis (indexing + 5,000-file notes), wiki permissions and wiki search; github/github-mcp-server toolsets (verified 2026).',
    updated: 'September 9, 2026',
    related: ['gitbook', 'wikijs', 'mkdocs', 'docusaurus'],
  },
  {
    slug: 'appflowy',
    name: 'AppFlowy',
    seoTitle: 'AppFlowy alternative with no self-host seat cap | tela',
    metaDescription:
      'AppFlowy\'s free self-host tier is one seat. tela self-hosts free for any number of users, keeps canonical markdown, and ships cited AI answers and a built-in MCP server.',
    heading: 'The AppFlowy alternative that is open source all the way down',
    lead: 'AppFlowy is a well-built open-source Notion alternative with a genuinely good native app. If you are self-hosting it, though, two details matter: the server that AppFlowy actually maintains for self-host is a closed-source commercial fork of its AGPL core, and its free self-host tier is one user seat per instance. tela is open core too — but the licensed part is company governance, not the product: the whole wiki, Atlas, Ask and the MCP server are AGPL and free, for as many people as you like.',
    rows: [
      { feature: 'License', tela: TELA_LICENSE_CORE, them: 'AGPL clients; the maintained self-host server is a closed-source commercial fork' },
      { feature: 'Self-hostable', tela: TELA_SELFHOST, them: 'Yes — but the free tier is one user seat per instance' },
      { feature: 'What is behind the paid tier', tela: 'Per-org SSO and audit logs; everyone else on the instance, and every feature, is free', them: 'The seats — the free self-host tier is one' },
      { feature: 'Storage', tela: TELA_STORAGE, them: 'CRDT documents (Yrs); markdown is import/export' },
      { feature: 'Ask your docs (AI)', tela: TELA_ASK, them: 'AI search — metered on cloud; self-host is bring-your-own model' },
      { feature: 'Agents read & write (MCP)', tela: TELA_MCP, them: 'Official, in the self-host stack, and only with a paid self-host license' },
      { feature: 'Generate docs from your code', tela: TELA_ATLAS, them: 'No' },
    ],
    whySwitch: [
      'The server you self-host is the open-source one — AppFlowy’s maintained self-host server is a closed-source fork of its AGPL core, where tela’s AGPL core is the whole product and the Enterprise add-on only covers per-org SSO and audit logs.',
      'Self-host for an actual team: AppFlowy’s free self-hosted tier is a single user seat per instance; tela does not count seats in its free core.',
      'Markdown stays canonical — and mounts as a folder of .md files that syncs both ways — while Atlas drafts pages from your repos and a built-in MCP server lets agents keep writing them.',
    ],
    mcpAnswer:
      'Yes, since November 2026: an official MCP service ships in AppFlowy\'s self-host stack, but it only works with a paid self-host license. tela\'s built-in MCP server reads and writes on every tier, the free self-hosted core included.',
    whenBetter:
      'AppFlowy is the better tool if you want Notion’s structure rather than a wiki: grids, boards and calendars with relations and rollups, all deepening release over release. It also has something tela does not — a real native Flutter app on desktop and mobile with true offline editing, and a free local-AI path that runs models on your own hardware through Ollama.',
    source: 'github.com/AppFlowy-IO: the AGPL LICENSE, the archived AppFlowy-Cloud notice, the AppFlowy-SelfHost-Commercial README and its MCP pull request; appflowy.com/pricing (verified December 2026).',
    related: ['affine', 'notion', 'coda'],
    updated: 'December 20, 2026',
  },
  {
    slug: 'affine',
    name: 'AFFiNE',
    seoTitle: 'AFFiNE alternative with no self-host seat cap | tela',
    metaDescription:
      'AFFiNE caps a self-hosted workspace at 10 seats without a license. tela has no seat cap, keeps canonical markdown you own, and ships cited AI answers and a read/write MCP server.',
    heading: 'The AFFiNE alternative for a team wiki you fully own',
    lead: 'AFFiNE is an ambitious open-source workspace, and its bet is the edgeless canvas — the same document as a page or an infinite whiteboard. It also ships a first-party MCP server, so this is not a comparison about who has agents. It is about licensing and shape: AFFiNE’s client is MIT but its self-host backend sits under a separate Enterprise Edition license, and a self-hosted workspace is capped at 10 seats without a Team license. tela is open core as well — the honest question is what each side puts behind the wall. AFFiNE gates the seats; tela gates per-org SSO and audit logs and leaves the product itself AGPL, uncapped and markdown-canonical.',
    rows: [
      { feature: 'License', tela: TELA_LICENSE_CORE, them: 'MIT client; the self-host backend is under its source-available Enterprise Edition license' },
      { feature: 'Self-hostable', tela: TELA_SELFHOST, them: 'Yes — a workspace is capped at 10 seats without a Team license' },
      { feature: 'What is behind the paid tier', tela: 'Per-org SSO and audit logs — the company layer', them: 'The seats — 10 per self-hosted workspace' },
      { feature: 'Storage', tela: TELA_STORAGE, them: 'BlockSuite/Yjs documents; markdown is import/export' },
      { feature: 'Ask your docs (AI)', tela: TELA_ASK, them: 'Yes — self-host requires bring-your-own API keys' },
      { feature: 'Agents read & write (MCP)', tela: TELA_MCP, them: 'Built-in MCP — read tools by default, write tools rolling out' },
      { feature: 'Generate docs from your code', tela: TELA_ATLAS, them: 'No' },
    ],
    whySwitch: [
      'No seat ceiling on a self-hosted install; AFFiNE caps a self-hosted workspace at 10 seats without a Team license, while tela does not count seats in its free core at all.',
      'Both are open core — the difference is where the wall sits. tela licenses per-org SSO and audit logs; everything a team actually writes with, including Atlas, Ask and the MCP server, is AGPL and free.',
      'Markdown is the document, not an export target: the same page is a .md file you can grep, diff, and mount as a folder that syncs both ways.',
      'Atlas generates a cited wiki from your repos and Jira — AFFiNE gives you a surface to write on, not one that drafts from your code and then scores its own coverage.',
    ],
    mcpAnswer:
      'Yes. AFFiNE has a built-in MCP server that is read-only by default; its write tools are limited to development and canary builds so far. tela\'s agents read and write over MCP on every tier.',
    whenBetter:
      'AFFiNE’s edgeless canvas is a real differentiator and tela has nothing like it: one document you can flip between a page and an infinite whiteboard, plus mind maps, presentation mode, and search that indexes text on the canvas. It is also local-first — unlimited local workspaces, free forever, no account — ships native mobile apps, and its docs actively support free self-hosting with prebuilt images. If your team thinks visually and wants diagramming and writing in one surface, AFFiNE is the more interesting tool.',
    source: 'github.com/toeverything/AFFiNE — root LICENSE and the backend EE license; docs.affine.pro self-host (seat quota, BYOK AI); affine.pro/mcp and /pricing (verified 2026).',
    related: ['appflowy', 'notion', 'coda', 'logseq'],
    updated: 'September 9, 2026',
  },
  {
    slug: 'dokuwiki',
    name: 'DokuWiki',
    seoTitle: 'Modern DokuWiki alternative with markdown and AI | tela',
    metaDescription:
      'A DokuWiki alternative for teams: markdown instead of wiki syntax, real-time co-editing instead of page locks, cited AI answers and a built-in MCP server. Open source and self-hosted.',
    heading: 'The modern, markdown-native DokuWiki alternative',
    lead: 'DokuWiki is a much-loved, GPL-licensed wiki that needs no database: pages are plain text files, backup is copying a folder, and it runs on almost any PHP host. Its age shows in the places a team feels every day: the default editor is DokuWiki\'s own wiki syntax, a page is locked while someone edits it, and AI and agent access come only from plugins. tela keeps the part DokuWiki got right, your content as plain files you can copy, but in markdown, and adds live co-editing, cited answers and a built-in MCP server.',
    rows: [
      { feature: 'License', tela: TELA_LICENSE, them: 'Open source (GPL-2.0)' },
      { feature: 'Markup and editor', tela: 'Markdown, with a WYSIWYG editor that writes it', them: 'DokuWiki wiki syntax with a toolbar; WYSIWYG only through plugins' },
      { feature: 'Files on your disk', tela: TELA_SYNC, them: 'Yes: plain text files, no database' },
      { feature: 'Live collaboration', tela: TELA_COLLAB, them: 'No: a page is locked while someone edits it' },
      { feature: 'Ask your docs (AI)', tela: TELA_ASK, them: 'Plugins only: an experimental AI chat plugin, and paid AI add-ons from a partner' },
      { feature: 'Agents read & write (MCP)', tela: TELA_MCP, them: 'A plugin, not core: an MCP plugin that exposes the remote API' },
      { feature: 'Generate docs from your code', tela: TELA_ATLAS, them: 'No' },
    ],
    whySwitch: [
      'Markdown instead of DokuWiki syntax, so pages move to and from other tools unchanged, and a space still mounts as a folder of .md files that syncs both ways.',
      'Edit together in real time instead of waiting for a page lock to clear.',
      'Ask your docs by meaning with citations, and let agents read and write through a built-in MCP server, without assembling plugins.',
      'Atlas drafts docs from your repos and Jira and lists what is still undocumented.',
    ],
    mcpAnswer:
      'Not in core. CosmoCode, a DokuWiki partner, publishes an open-source MCP plugin that exposes its remote API for reading and writing, with a newer OAuth version for paying partners. tela\'s MCP server is built in, scoped per token, and needs nothing installed.',
    whenBetter:
      'DokuWiki is hard to beat for tiny operations: no database, plain files you back up by copying a directory, a large plugin library, access control per page or namespace, and it runs on modest PHP hosting. For a small, stable wiki that one admin keeps alive with almost no infrastructure, it remains an excellent choice.',
    source: 'dokuwiki.org: features, locking, ACL and database FAQ; the dokuwiki/dokuwiki repository; CosmoCode\'s AI chat and MCP plugins (verified December 2026).',
    related: ['mediawiki', 'wikijs', 'bookstack', 'xwiki'],
    updated: 'December 20, 2026',
  },
  {
    slug: 'xwiki',
    name: 'XWiki',
    seoTitle: 'XWiki alternative: lighter, markdown-native, AI built in | tela',
    metaDescription:
      'An XWiki alternative without the Java stack: an open-source (AGPL) markdown team wiki with live co-editing, cited AI answers and an MCP server, self-hosted from Docker.',
    heading: 'The lightweight, markdown-native XWiki alternative',
    lead: 'XWiki is the most capable open-source enterprise wiki: LGPL, real-time WYSIWYG editing, fine-grained rights, structured data and hundreds of extensions, with XWiki SAS behind it for support and hosting. It is also the heaviest to run: Java 21, a servlet container and a relational database, with content in XWiki\'s own syntax. tela is the lighter shape for teams that want a wiki rather than an application platform: markdown pages, a docker-compose stack, and AI answers and agent access in the free core.',
    rows: [
      { feature: 'License', tela: TELA_LICENSE, them: 'Open source (LGPL-2.1)' },
      { feature: 'Storage', tela: TELA_STORAGE, them: 'XWiki syntax in a relational database, edited through CKEditor or wiki syntax' },
      { feature: 'To run it', tela: 'A docker-compose stack, or the free cloud tier', them: 'Java 21, a servlet container such as Tomcat, and a relational database' },
      { feature: 'Live collaboration', tela: TELA_COLLAB, them: 'Yes: real-time WYSIWYG editing, on by default since 16.9' },
      { feature: 'Ask your docs (AI)', tela: TELA_ASK, them: 'The LLM Application extension: chat and retrieval over the wiki with models you choose, still in beta' },
      { feature: 'Agents read & write (MCP)', tela: TELA_MCP, them: 'Official open-source MCP extension; write tools are off by default' },
      { feature: 'Generate docs from your code', tela: TELA_ATLAS, them: 'No' },
    ],
    whySwitch: [
      'Far less to operate: one docker-compose stack instead of a Java servlet container and its database.',
      'Markdown is the source of truth, so content moves freely and mounts as a folder of .md files that syncs both ways; XWiki keeps its own syntax in a database.',
      'Cited answers and agent access ship in the free core rather than as extensions to install and configure.',
      'Atlas generates a cited wiki from your repos and Jira and measures what is still undocumented.',
    ],
    mcpAnswer:
      'Yes. XWiki has an official, open-source MCP server extension with 18 tools that respects XWiki\'s access rights; its write tools are off by default. tela\'s MCP server is built into the core, reads and writes, and is scoped per token.',
    whenBetter:
      'XWiki is the better choice when you need a wiki that is also an application platform: structured data, forms and scripted apps, a deep extension catalogue, fine-grained rights across wikis, spaces and pages, and a vendor (XWiki SAS) selling support and hosting. For a large organization with those needs, it is a serious option.',
    source: 'xwiki.org: license, download and requirements pages; extensions.xwiki.org LLM Application; xwiki.com MCP server and pricing pages (verified December 2026).',
    related: ['confluence', 'mediawiki', 'dokuwiki', 'bookstack'],
    updated: 'December 20, 2026',
  },
];

export const competitorSlugs = competitors.map((c) => c.slug);
