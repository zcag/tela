// Data for the /alternatives/<slug> list pages ("best X alternatives"). The page
// template (src/pages/alternatives/[slug].astro), the hub and the sitemap read
// from here.
//
// Why these exist: Search Console shows tela's /compare pages on page 1 for
// "X alternative" but on pages 4 to 8 for "X alternatives". Google reads the
// plural as a request for a list, and every page-1 result for it is one. A
// one-to-one compare page cannot rank there; a list can.
//
// Rules (same voice as compare.ts, plus):
//   - Facts about other tools come from their own docs, pricing and LICENSE
//     files, checked on the date in `source`. Say "none official" rather than
//     "none" unless that was checked.
//   - Every entry, tela included, has a `watch` line saying what it is worse at.
//   - tela goes first only where it genuinely fits the searcher's job (a team
//     wiki); where the job is a public docs site, it goes lower and says so.
//   - Keep tool facts price-agnostic (plan shapes, not figures), so a price
//     change never stales a page.

export interface Tool {
  name: string;
  license: string;
  licenseShort: string;
  selfHost: string;
  selfHostShort: string;
  ai: string;
  mcp: string;
  storage: string;
  /** Slug of the tela-vs-this /compare page, when there is one. */
  compare?: string;
}

export interface ListEntry {
  tool: string;
  bestFor: string;
  why: string;
  watch: string;
}

export interface AltList {
  slug: string;
  /** The tool being replaced, as searchers write it ("GitBook"). */
  target: string;
  seoTitle: string;
  metaDescription: string;
  heading: string;
  lead: string;
  /** Optional context sections rendered before the entries (trusted HTML). */
  intro?: { heading: string; html: string }[];
  entries: ListEntry[];
  chooser: { need: string; pick: string }[];
  method: string;
  faqs: { q: string; a: string }[];
  /** Slug of the matching /compare page (tela vs target). */
  compare?: string;
  related?: string[];
  updated: string;
  source: string;
}

export const ALTERNATIVES_UPDATED = 'December 20, 2026';

export const tools: Record<string, Tool> = {
  tela: {
    name: 'tela',
    license: 'Open source (AGPL-3.0). A paid Enterprise add-on covers per-org SSO and audit logs; the wiki itself is the free core',
    licenseShort: 'Open source (AGPL)',
    selfHost: 'Yes, free for any number of users, from Docker. A free cloud tier covers one person',
    selfHostShort: 'Yes, free',
    ai: 'Ranked full-text search always, plus semantic Ask that answers with citations (provided on cloud; bring your own model when self-hosting)',
    mcp: 'Built in, read and write, scoped per token, unmetered on every tier',
    storage: 'Canonical markdown, mountable as a folder of .md files that syncs both ways',
  },
  gitbook: {
    name: 'GitBook',
    license: 'Proprietary platform; only the renderer for published sites is open source (GPLv3)',
    licenseShort: 'Proprietary',
    selfHost: 'No. The editor and Git Sync are cloud only; the published-site renderer can be self-hosted, unsupported',
    selfHostShort: 'No',
    ai: 'Ask and chat answers on paid plans, metered in credits; the GitBook Agent is capped on the free plan',
    mcp: 'Official and read-only, over published docs, on every plan',
    storage: 'A block-based web editor, with optional two-way sync to markdown in GitHub or GitLab',
    compare: 'gitbook',
  },
  mintlify: {
    name: 'Mintlify',
    license: 'Proprietary SaaS',
    licenseShort: 'Proprietary',
    selfHost: 'Enterprise plan only',
    selfHostShort: 'Enterprise only',
    ai: 'An assistant that answers with citations, on Pro and up, billed in credits',
    mcp: 'A read-only docs server for your readers on every plan, plus an admin server that edits pages and opens pull requests',
    storage: 'MDX files in your git repo, edited locally or in its web editor; a push deploys',
    compare: 'mintlify',
  },
  docusaurus: {
    name: 'Docusaurus',
    license: 'Open source (MIT)',
    licenseShort: 'Open source (MIT)',
    selfHost: 'Yes: a static site generator, so you build it and host the output anywhere',
    selfHostShort: 'Yes (static site)',
    ai: 'None built in; Ask AI comes through Algolia DocSearch, which needs an Algolia index',
    mcp: 'No official server',
    storage: 'Markdown and MDX files in git, turned into a site by a build step',
    compare: 'docusaurus',
  },
  starlight: {
    name: 'Astro Starlight',
    license: 'Open source (MIT)',
    licenseShort: 'Open source (MIT)',
    selfHost: 'Yes: a static site generator built on Astro',
    selfHostShort: 'Yes (static site)',
    ai: 'None built in; Ask AI is possible through the official DocSearch plugin. Pagefind search works with no setup',
    mcp: 'No official server',
    storage: 'Markdown and MDX files in git, turned into a site by a build step',
  },
  zensical: {
    name: 'Zensical (and Material for MkDocs)',
    license: 'Open source (MIT)',
    licenseShort: 'Open source (MIT)',
    selfHost: 'Yes: a static site generator',
    selfHostShort: 'Yes (static site)',
    ai: 'None built in',
    mcp: 'No official server',
    storage: 'Markdown in git; it reads an existing mkdocs.yml and can keep the Material look',
    compare: 'mkdocs',
  },
  vitepress: {
    name: 'VitePress',
    license: 'Open source (MIT)',
    licenseShort: 'Open source (MIT)',
    selfHost: 'Yes: a static site generator built on Vite',
    selfHostShort: 'Yes (static site)',
    ai: 'None built in; Algolia Ask AI is supported',
    mcp: 'No official server',
    storage: 'Markdown files in git, turned into a site by a build step',
  },
  readme: {
    name: 'ReadMe',
    license: 'Proprietary SaaS',
    licenseShort: 'Proprietary',
    selfHost: 'No',
    selfHostShort: 'No',
    ai: 'AI answers and writing tools; the fuller agent features are on paid plans',
    mcp: 'Official: a per-project server built from your OpenAPI spec, and a server that edits your project through the ReadMe API',
    storage: 'A web editor with MDX components, with two-way git sync',
  },
  notion: {
    name: 'Notion',
    license: 'Proprietary SaaS',
    licenseShort: 'Proprietary',
    selfHost: 'No: cloud only, with offline pages in the desktop and mobile apps',
    selfHostShort: 'No',
    ai: 'Notion AI: a trial on Free and Plus, monthly credits on Business and up',
    mcp: 'Official hosted server that reads and writes, on every plan',
    storage: 'Proprietary blocks in Notion\'s cloud; markdown is an export format',
    compare: 'notion',
  },
  coda: {
    name: 'Superhuman Docs (formerly Coda)',
    license: 'Proprietary SaaS',
    licenseShort: 'Proprietary',
    selfHost: 'No: cloud only',
    selfHostShort: 'No',
    ai: 'Its assistant, Go: a limited trial on Free, included on paid plans',
    mcp: 'Official hosted server that reads and writes on paid plans; read-only and capped on Free',
    storage: 'Proprietary docs with tables, formulas and Packs',
    compare: 'coda',
  },
  appflowy: {
    name: 'AppFlowy',
    license: 'AGPL-3.0 client; the maintained self-host server is a closed commercial build',
    licenseShort: 'Open-core (AGPL client)',
    selfHost: 'Yes, but the free self-host tier is one user seat (plus up to three guest editors), web only',
    selfHostShort: '1 free seat',
    ai: 'Built in, including a local AI option',
    mcp: 'Official, in the self-host stack, and it needs a paid self-host license',
    storage: 'CRDT documents; markdown is import and export',
    compare: 'appflowy',
  },
  affine: {
    name: 'AFFiNE',
    license: 'MIT client; the server is under AFFiNE\'s source-available Enterprise Edition license',
    licenseShort: 'Source-available server',
    selfHost: 'Yes, capped at 10 seats per workspace without a Team license',
    selfHostShort: 'Up to 10 seats free',
    ai: 'A paid add-on on cloud; bring your own API keys when self-hosting',
    mcp: 'Built in, read-only by default; write tools are not generally available yet',
    storage: 'Block documents with a whiteboard canvas; markdown is import and export',
    compare: 'affine',
  },
  anytype: {
    name: 'Anytype',
    license: 'Any Source Available License (client and core); the sync protocol is MIT',
    licenseShort: 'Source-available',
    selfHost: 'You can run your own sync network, which Anytype describes as for personal use or testing',
    selfHostShort: 'Sync network only',
    ai: 'None built in',
    mcp: 'Official server that reads and writes through the desktop app\'s local API',
    storage: 'A local-first, end-to-end encrypted object graph',
  },
  obsidian: {
    name: 'Obsidian',
    license: 'Proprietary (free for any use, including commercial)',
    licenseShort: 'Proprietary',
    selfHost: 'The app is local; Sync and Publish are hosted, with no on-premises option',
    selfHostShort: 'Local app',
    ai: 'None official (community plugins)',
    mcp: 'None official (community servers)',
    storage: 'Plain markdown files in a folder on your disk',
    compare: 'obsidian',
  },
  logseq: {
    name: 'Logseq',
    license: 'Open source (AGPL-3.0)',
    licenseShort: 'Open source (AGPL)',
    selfHost: 'A local app; the 2.0 database version is in beta, and its sync is invite-only so far',
    selfHostShort: 'Local app',
    ai: 'None official',
    mcp: 'Built into the desktop app, local only, reads and writes',
    storage: 'Markdown files in Logseq OG; a local database graph in the 2.0 beta',
    compare: 'logseq',
  },
  siyuan: {
    name: 'SiYuan',
    license: 'Open source (AGPL-3.0)',
    licenseShort: 'Open source (AGPL)',
    selfHost: 'Yes, with an official Docker image',
    selfHostShort: 'Yes',
    ai: 'An AI agent and semantic search, with your own model provider',
    mcp: 'Built in, with write tools, admin-only',
    storage: 'Block-based documents with a markdown editor',
  },
  outline: {
    name: 'Outline',
    license: 'Business Source License 1.1: source-available, converting to Apache 2.0 in 2030',
    licenseShort: 'Source-available (BSL)',
    selfHost: 'Yes: a free Community Edition with limited features, or paid self-hosted Business and Enterprise',
    selfHostShort: 'Yes',
    ai: 'AI answers on Business plans, cloud or self-hosted',
    mcp: 'Official server that reads and writes, cloud and self-hosted',
    storage: 'ProseMirror JSON in Postgres; markdown is import and export',
    compare: 'outline',
  },
  bookstack: {
    name: 'BookStack',
    license: 'Open source (MIT)',
    licenseShort: 'Open source (MIT)',
    selfHost: 'Yes, fully, with nothing held back; there is no official cloud',
    selfHostShort: 'Yes, free',
    ai: 'None built in',
    mcp: 'None official (requested on its tracker; community projects wrap the API)',
    storage: 'HTML in MySQL or MariaDB, with an optional markdown editor',
    compare: 'bookstack',
  },
  wikijs: {
    name: 'Wiki.js',
    license: 'Open source (AGPL-3.0)',
    licenseShort: 'Open source (AGPL)',
    selfHost: 'Yes, free; version 3 needs PostgreSQL 17 or later and Node 26',
    selfHostShort: 'Yes, free',
    ai: 'None, by design',
    mcp: 'Built into 3.x, off by default; reads, and writes when a token allows it',
    storage: 'Markdown (or AsciiDoc, or its visual editor), with optional Git sync',
    compare: 'wikijs',
  },
  docmost: {
    name: 'Docmost',
    license: 'AGPL-3.0 core plus a commercial module for paid editions',
    licenseShort: 'Open-core (AGPL)',
    selfHost: 'Yes; AI, MCP, SSO and page-level permissions need a Business or Enterprise license',
    selfHostShort: 'Yes (core free)',
    ai: 'Built in, with a Business or Enterprise license',
    mcp: 'First-party, with a Business or Enterprise license',
    storage: 'ProseMirror JSON in Postgres; markdown is import and export',
    compare: 'docmost',
  },
  dokuwiki: {
    name: 'DokuWiki',
    license: 'Open source (GPL-2.0)',
    licenseShort: 'Open source (GPL)',
    selfHost: 'Yes, on plain PHP hosting, with no database',
    selfHostShort: 'Yes, free',
    ai: 'Plugins only',
    mcp: 'A community plugin, not core',
    storage: 'Plain text files in DokuWiki syntax',
    compare: 'dokuwiki',
  },
  xwiki: {
    name: 'XWiki',
    license: 'Open source (LGPL-2.1)',
    licenseShort: 'Open source (LGPL)',
    selfHost: 'Yes: Java 21, a servlet container and a relational database. XWiki SAS also sells support and hosting',
    selfHostShort: 'Yes (Java stack)',
    ai: 'The LLM Application extension, in beta, with models you choose',
    mcp: 'Official open-source extension; write tools are off by default',
    storage: 'XWiki syntax in a relational database',
    compare: 'xwiki',
  },
  mediawiki: {
    name: 'MediaWiki',
    license: 'Open source (GPL-2.0 or later)',
    licenseShort: 'Open source (GPL)',
    selfHost: 'Yes, on PHP and a database; heavy to run for a team wiki',
    selfHostShort: 'Yes, free',
    ai: 'None in core',
    mcp: 'None in core (a third-party server exists)',
    storage: 'Wikitext in a database',
    compare: 'mediawiki',
  },
  confluence: {
    name: 'Confluence',
    license: 'Proprietary',
    licenseShort: 'Proprietary',
    selfHost: 'Data Center only: closed to new customers since March 30, 2026, and ending March 28, 2029',
    selfHostShort: 'Ending 2029',
    ai: 'Rovo, included on paid plans with monthly credits',
    mcp: 'Rovo MCP server, Confluence Cloud only',
    storage: 'Its own XML-based storage format',
    compare: 'confluence',
  },
};

export const altLists: AltList[] = [
  {
    slug: 'gitbook',
    target: 'GitBook',
    seoTitle: '8 best GitBook alternatives in 2026 (open source first) | tela',
    metaDescription:
      'Eight GitBook alternatives compared: open-source and self-hosted options like tela, Outline, BookStack, Docusaurus and Starlight, plus Mintlify. License, AI and MCP for each.',
    heading: '8 GitBook alternatives in 2026: open-source, self-hosted and hosted',
    lead: 'GitBook is polished, but its editor is cloud only, pricing is per site plus per user, and its MCP server only reads published docs. Which alternative fits depends on the job you used GitBook for: a team wiki for internal knowledge, or a public docs site for a product. This list covers both, open-source options first, with the catch for each.',
    intro: [
      {
        heading: 'Two jobs called "GitBook alternative"',
        html: '<p><strong>Internal knowledge</strong> (runbooks, decisions, onboarding) wants a wiki: browser editing for everyone, permissions, search across everything. That is tela, Outline, BookStack, Docmost and Wiki.js below.</p>\n<p><strong>Public product or library docs</strong> want a docs site: versioning, a polished theme, docs kept next to the code. That is Docusaurus, Starlight and Mintlify below. If you need the old GitBook book format, its maintained fork is <a href="https://github.com/honkit/honkit" rel="noopener">HonKit</a>.</p>',
      },
    ],
    entries: [
      {
        tool: 'tela',
        bestFor: 'Internal team docs, open source and AI-native',
        why: 'tela is an open-source (AGPL) team wiki you can self-host free for any number of users, or use on a free cloud tier. Pages are canonical markdown that mounts as a folder and syncs both ways, answers over your docs cite their sources, agents read and write over a built-in MCP server, and Atlas drafts a cited wiki from your repos and Jira and reports what is still undocumented. Any space can be published to the open web.',
        watch: 'It is a team wiki, not a docs-site builder: no versioned docs, no multi-language sites, no custom React components. For polished public product docs, GitBook or Mintlify do more.',
      },
      {
        tool: 'outline',
        bestFor: 'A polished wiki you can self-host',
        why: 'Among self-hostable tools, Outline comes closest to GitBook\'s editing feel: fast, clean, real-time editing, good search, and an official MCP server that reads and writes.',
        watch: 'It is source-available (BSL 1.1), not open source; there is no free cloud plan, and AI answers need a Business plan.',
      },
      {
        tool: 'bookstack',
        bestFor: 'Simple, structured docs with little to run',
        why: 'BookStack organizes docs as shelves, books, chapters and pages, which maps well onto GitBook\'s spaces. It is MIT-licensed, free to self-host with nothing held back, and easy to operate.',
        watch: 'No real-time co-editing, no built-in AI and no official MCP server, and content is stored as HTML.',
      },
      {
        tool: 'docmost',
        bestFor: 'A collaborative open-source wiki',
        why: 'Docmost is AGPL, self-hostable and collaborative in real time in its free edition, with spaces, comments and a polished block editor.',
        watch: 'AI, the MCP server, SSO and page-level permissions need a Business or Enterprise license, and pages are stored as ProseMirror JSON.',
      },
      {
        tool: 'wikijs',
        bestFor: 'Markdown with Git sync and many sign-in options',
        why: 'Wiki.js is AGPL, markdown-native and can keep its content in a Git repository. Version 3, released in November 2026, added real-time co-editing and a built-in MCP server.',
        watch: '3.x is a new rewrite, moving from 2.x is an export and import, and AI answers are left out by design.',
      },
      {
        tool: 'docusaurus',
        bestFor: 'Versioned public docs in git',
        why: 'For open-source libraries and developer products, Docusaurus is the standard free choice: MDX in your repo, versioning, i18n and React components, hosted anywhere.',
        watch: 'It is for developers only (no web editor), and you run the build, hosting and search yourself.',
      },
      {
        tool: 'starlight',
        bestFor: 'A lighter docs site than Docusaurus',
        why: 'Starlight builds fast, accessible docs sites from markdown in git, with search that works out of the box.',
        watch: 'Still 0.x, and still git-first, so non-developers will not edit it.',
      },
      {
        tool: 'mintlify',
        bestFor: 'The closest hosted replacement',
        why: 'If you like GitBook\'s hosted polish but want docs-as-code underneath, Mintlify keeps MDX in your repo, deploys on every push, gives non-developers a web editor, and has MCP servers for readers and for editing.',
        watch: 'Proprietary like GitBook: self-hosting is Enterprise only, and its AI is billed in credits.',
      },
    ],
    chooser: [
      { need: 'Internal wiki, open source, AI and agents included', pick: 'tela' },
      { need: 'Internal wiki with the most polished editor, license not a concern', pick: 'Outline' },
      { need: 'The simplest thing to self-host', pick: 'BookStack' },
      { need: 'Public docs for an open-source project', pick: 'Docusaurus or Starlight' },
      { need: 'Hosted, polished public docs from a repo', pick: 'Mintlify' },
      { need: 'The old GitBook book format', pick: 'HonKit, the maintained fork of the legacy GitBook CLI' },
    ],
    method: 'We split the field by job (internal wiki or public docs site), since that decides more than any feature list, and included the tools most often weighed against GitBook for each. Open-source and self-hostable options come first because that is what most people leaving GitBook ask for. Facts come from each tool\'s own docs, pricing page and license, checked in December 2026.',
    faqs: [
      {
        q: 'Is there an open-source version of GitBook?',
        a: 'Not of today\'s product: only the renderer for published GitBook sites is open source (GPLv3), and the editor is cloud only. The legacy GitBook CLI is deprecated; HonKit is its maintained fork. For a fully open-source alternative, tela, Docmost and Wiki.js are AGPL wikis, BookStack is an MIT wiki, and Docusaurus and Starlight are MIT docs-site generators.',
      },
      {
        q: 'What is the best free GitBook alternative?',
        a: 'For a team wiki, tela and BookStack are free to self-host for any number of users. For a public docs site, Docusaurus and Starlight are free and open source. Mintlify has a free plan for up to five editors, with its AI on paid plans.',
      },
      {
        q: 'Can I self-host GitBook?',
        a: 'No. GitBook\'s editor and Git Sync are cloud only; only its published-site renderer can be self-hosted, and GitBook does not support that. Every tool on this list except Mintlify (Enterprise only) can be self-hosted.',
      },
      {
        q: 'Which GitBook alternative works best with AI agents?',
        a: 'tela, Outline and Wiki.js 3 have MCP servers that agents can write through; Docmost\'s needs a paid license, and Mintlify\'s editing server needs an interactive login. GitBook\'s own MCP server is read-only over published docs.',
      },
    ],
    compare: 'gitbook',
    related: ['docusaurus', 'confluence', 'outline'],
    updated: 'December 20, 2026',
    source: 'Sources: each tool\'s own docs, pricing page and license (GitBook, tela, Outline, BookStack, Docmost, Wiki.js, Docusaurus, Starlight, Mintlify).',
  },
  {
    slug: 'confluence',
    target: 'Confluence',
    seoTitle: 'Self-hosted Confluence alternatives for 2026 (8 picks) | tela',
    metaDescription:
      'Confluence Data Center ends in March 2029. Eight alternatives you can self-host, from tela and XWiki to BookStack and Docmost, with licenses, AI and MCP compared.',
    heading: '8 Confluence alternatives you can self-host, compared',
    lead: 'Atlassian is ending self-hosted Confluence: Data Center closed to new customers on March 30, 2026 and reaches end of life on March 28, 2029. If your docs need to stay on your own servers, or you are simply done with Confluence\'s weight, these are the alternatives worth comparing. All of them self-host, and each says what it is worse at.',
    intro: [
      {
        heading: 'The Confluence Data Center timeline',
        html: '<ul>\n<li><strong>February 15, 2024:</strong> Confluence Server reached end of support.</li>\n<li><strong>March 30, 2026:</strong> no new Data Center subscriptions for new customers.</li>\n<li><strong>March 30, 2028:</strong> existing customers can no longer buy new licenses, apps or expansions.</li>\n<li><strong>March 28, 2029:</strong> end of life. Licenses expire and instances become read-only.</li>\n</ul>\n<p>Atlassian\'s option for regulated teams after that is Government Cloud or Isolated Cloud, both hosted by Atlassian. Rovo, Confluence\'s AI, and its MCP server are cloud features.</p>',
      },
    ],
    entries: [
      {
        tool: 'tela',
        bestFor: 'A light, AI-native wiki you own',
        why: 'tela is an open-source (AGPL) team wiki you can self-host free for any number of users. It is far lighter than Confluence, keeps pages as markdown, answers questions with citations without credit accounting, lets agents read and write over MCP, and Atlas keeps a wiki generated from your repos and Jira projects, with every page showing how fresh it is.',
        watch: 'No Confluence importer (import takes a markdown folder), no SAML or SCIM, and it documents from Jira rather than driving Jira workflows.',
      },
      {
        tool: 'xwiki',
        bestFor: 'The closest in enterprise depth',
        why: 'XWiki is the most Confluence-like open-source option in scope: real-time WYSIWYG editing, fine-grained rights across spaces, structured data, hundreds of extensions, an official MCP extension, and XWiki SAS selling support and hosting.',
        watch: 'It is as heavy to run as Confluence: Java 21, a servlet container and a relational database.',
      },
      {
        tool: 'docmost',
        bestFor: 'The closest in editing feel',
        why: 'Docmost looks and works much like Confluence: spaces, a block editor, inline comments and real-time collaboration in its free AGPL edition.',
        watch: 'AI, MCP, SSO and page-level permissions need a Business or Enterprise license.',
      },
      {
        tool: 'bookstack',
        bestFor: 'The simplest to run',
        why: 'BookStack is MIT-licensed, easy to host, and gives non-technical teams a clear shelves, books and chapters structure with nothing held back.',
        watch: 'No real-time co-editing, no built-in AI and no official MCP server.',
      },
      {
        tool: 'outline',
        bestFor: 'Polished, if source-available is fine',
        why: 'Outline is a fast, polished wiki with real-time editing and an official MCP server, and it self-hosts.',
        watch: 'Its BSL 1.1 license is source-available, not open source, and AI answers need a Business plan.',
      },
      {
        tool: 'wikijs',
        bestFor: 'Markdown, Git sync, many sign-in options',
        why: 'Wiki.js is AGPL and markdown-native, with Git sync and a wide choice of authentication providers; version 3 added real-time co-editing and an MCP server.',
        watch: 'Version 3 is a new rewrite, and it has no AI by design.',
      },
      {
        tool: 'mediawiki',
        bestFor: 'Very large, public-style wikis',
        why: 'MediaWiki runs Wikipedia: proven at enormous scale, with a vast extension library.',
        watch: 'Wikitext, no real-time co-editing in core, and a heavy admin load for an internal wiki.',
      },
      {
        tool: 'dokuwiki',
        bestFor: 'A small wiki with no database',
        why: 'DokuWiki stores pages as plain text files, so it runs on basic PHP hosting and backs up by copying a folder.',
        watch: 'Wiki syntax, page locks instead of co-editing, and AI or MCP only through plugins.',
      },
    ],
    chooser: [
      { need: 'Lightweight, AI and agents included, open source', pick: 'tela' },
      { need: 'Enterprise rights and structured data', pick: 'XWiki' },
      { need: 'A Confluence-like editor', pick: 'Docmost' },
      { need: 'Least to operate', pick: 'BookStack or DokuWiki' },
      { need: 'Polished, source-available is acceptable', pick: 'Outline' },
      { need: 'A large public wiki', pick: 'MediaWiki' },
    ],
    method: 'Every tool here can run on your own servers, because that is the question Data Center\'s end of life forces. We included the self-hostable wikis most often weighed against Confluence. Facts come from each tool\'s own docs, pricing page and license, and the Data Center dates from Atlassian\'s own announcement, checked in December 2026.',
    faqs: [
      {
        q: 'Is Confluence Data Center being discontinued?',
        a: 'Yes. Atlassian stopped selling Data Center to new customers on March 30, 2026, stops selling new licenses and apps to existing customers on March 30, 2028, and ends it on March 28, 2029, when instances become read-only.',
      },
      {
        q: 'What is the best open-source alternative to Confluence?',
        a: 'For a light, AI-native team wiki: tela (AGPL). For enterprise depth: XWiki (LGPL). For the most Confluence-like editor: Docmost (AGPL, open core). For the simplest setup: BookStack (MIT).',
      },
      {
        q: 'Can I move from Confluence to tela?',
        a: 'Not with a one-click importer today. tela imports a folder of markdown, so the route is exporting Confluence pages, converting them to markdown, and importing the folder.',
      },
    ],
    compare: 'confluence',
    related: ['self-hosted-notion', 'outline', 'bookstack'],
    updated: 'December 20, 2026',
    source: 'Sources: Atlassian\'s Ascend announcement and Server end-of-support post; each tool\'s own docs, pricing page and license (tela, XWiki, Docmost, BookStack, Outline, Wiki.js, MediaWiki, DokuWiki).',
  },
  {
    slug: 'self-hosted-notion',
    target: 'Notion',
    seoTitle: 'Self-hosted Notion alternatives in 2026: 7 compared | tela',
    metaDescription:
      'Notion cannot be self-hosted. Seven alternatives you can run on your own server: tela, AppFlowy, AFFiNE, Docmost, Outline, Anytype and SiYuan, with the seat caps and catches.',
    heading: '7 self-hosted Notion alternatives, compared',
    lead: 'Notion has no self-hosted or on-premises edition, on any plan; offline mode keeps pages on your devices, but the workspace stays in Notion\'s cloud. If you want your workspace on your own server, these are the realistic options. The fine print matters more than the feature lists: several "self-hosted" tools cap free seats or keep their server closed.',
    entries: [
      {
        tool: 'tela',
        bestFor: 'A team wiki with no seat cap',
        why: 'tela is an AGPL team wiki that self-hosts free from Docker for any number of users. Pages are canonical markdown that syncs to a folder, editing is real-time, answers cite your pages, agents read and write over MCP, and spreadsheets and presentations are page types.',
        watch: 'No Notion-style relational databases, boards or calendars: tela covers the docs and wiki half of Notion, not the project-management half.',
      },
      {
        tool: 'appflowy',
        bestFor: 'The most Notion-like interface',
        why: 'AppFlowy follows Notion\'s model most closely: docs, grids, boards and calendars, with native desktop and mobile apps and an AGPL client.',
        watch: 'The maintained self-host server is a closed commercial build whose free tier is one seat, web only, and its MCP server needs a paid license.',
      },
      {
        tool: 'affine',
        bestFor: 'Docs plus a whiteboard',
        why: 'AFFiNE puts documents, databases and an edgeless whiteboard in one workspace, and its MCP server is built in.',
        watch: 'A self-hosted workspace is capped at 10 seats without a license, the server is source-available, and MCP write tools are not generally available.',
      },
      {
        tool: 'docmost',
        bestFor: 'A collaborative team wiki',
        why: 'Docmost is AGPL with real-time collaboration, spaces and comments in its free edition.',
        watch: 'AI, MCP, SSO and page-level permissions need a paid license, and it is a wiki rather than a database tool.',
      },
      {
        tool: 'outline',
        bestFor: 'A polished knowledge base',
        why: 'Outline is fast and clean, with real-time editing, collections and an official MCP server.',
        watch: 'Source-available (BSL 1.1), AI answers on Business plans only, and no Notion-style databases.',
      },
      {
        tool: 'anytype',
        bestFor: 'Private, encrypted, local-first',
        why: 'Anytype keeps a local-first, end-to-end encrypted graph of typed objects that covers some of what Notion databases do, and lets you run your own sync network.',
        watch: 'Its license is source-available, and Anytype describes self-hosted sync as for personal use or testing.',
      },
      {
        tool: 'siyuan',
        bestFor: 'One person, self-hosted',
        why: 'SiYuan is AGPL, block-based and self-hostable from Docker, with an AI agent and an MCP server using your own model.',
        watch: 'It is a personal tool: no real-time co-editing for a team.',
      },
    ],
    chooser: [
      { need: 'Team docs and wiki, no seat cap', pick: 'tela' },
      { need: 'Notion\'s databases and boards, one user', pick: 'AppFlowy' },
      { need: 'Databases and boards for a small team', pick: 'AFFiNE (up to 10 seats free)' },
      { need: 'Open-source team wiki, paid tier for AI', pick: 'Docmost' },
      { need: 'Encrypted personal knowledge', pick: 'Anytype or SiYuan' },
    ],
    method: 'Every tool here runs on your own server. We looked past "self-hostable" to what the free self-hosted edition actually allows (seats, features, whether the server is open), from each project\'s own docs, license files and pricing pages, checked in December 2026.',
    faqs: [
      {
        q: 'Can Notion be self-hosted?',
        a: 'No. Notion is cloud only on every plan, with no on-premises edition. Offline mode keeps selected pages on your devices, but your workspace stays on Notion\'s servers.',
      },
      {
        q: 'Which self-hosted Notion alternative has no user limit?',
        a: 'tela\'s free self-hosted core has no seat cap. AppFlowy\'s free self-host tier is one seat, and AFFiNE caps a workspace at 10 seats without a license.',
      },
      {
        q: 'Is there an open-source Notion alternative?',
        a: 'For a team: tela and Docmost are AGPL, and AppFlowy\'s client is AGPL though its maintained self-host server is closed. SiYuan is AGPL for personal use. AFFiNE\'s server and Anytype are source-available, and Outline is BSL.',
      },
    ],
    compare: 'notion',
    related: ['coda', 'affine', 'confluence'],
    updated: 'December 20, 2026',
    source: 'Sources: notion.com pricing and help center; each tool\'s own docs, license files and pricing (tela, AppFlowy, AFFiNE, Docmost, Outline, Anytype, SiYuan).',
  },
  {
    slug: 'coda',
    target: 'Coda',
    seoTitle: 'Coda alternatives in 2026: 7 picks, self-hosted ones too | tela',
    metaDescription:
      'Coda is now Superhuman Docs. Seven alternatives compared, from Notion to self-hosted, open-source options like tela and Docmost, with what each one is worse at.',
    heading: '7 Coda alternatives in 2026, including self-hosted ones',
    lead: 'Coda became Superhuman Docs in July 2026: the same doc-meets-app product under a new name, still proprietary and cloud only. If you are looking around, start from what you used it for. For tables, formulas and interactive docs, the closest replacements are other all-in-one workspaces. For team documentation, a wiki you can own fits better than a canvas.',
    entries: [
      {
        tool: 'notion',
        bestFor: 'The closest all-in-one workspace',
        why: 'Notion covers most of what teams built in Coda: docs, databases with relations and rollups, templates, and a huge ecosystem. Its official MCP server reads and writes on every plan.',
        watch: 'Cloud only and proprietary, like Coda, and Notion AI past the trial needs Business or above. Formulas and buttons are less app-like than Coda\'s.',
      },
      {
        tool: 'tela',
        bestFor: 'Team docs you can self-host',
        why: 'If Coda was where your team wrote things down, tela is an open-source (AGPL) team wiki you can self-host free for any number of users. Pages stay canonical markdown, answers cite your pages, agents read and write over MCP, unmetered, and spreadsheets with formulas are a page type for the lighter table work.',
        watch: 'No Packs, buttons or automations: tela is a wiki, not an app builder, so Coda docs that worked as internal tools will not move over.',
      },
      {
        tool: 'appflowy',
        bestFor: 'Databases and boards with an open client',
        why: 'AppFlowy offers docs plus grids, boards and calendars, with native desktop and mobile apps and an AGPL client.',
        watch: 'The maintained self-host server is a closed commercial build whose free tier is one seat, and its MCP server needs a paid self-host license.',
      },
      {
        tool: 'affine',
        bestFor: 'Docs, databases and a whiteboard',
        why: 'AFFiNE combines documents, databases and an edgeless whiteboard in one workspace, and can be self-hosted.',
        watch: 'The server is source-available, a self-hosted workspace is capped at 10 seats without a license, and MCP write tools are not generally available.',
      },
      {
        tool: 'outline',
        bestFor: 'A polished team knowledge base',
        why: 'For the documentation side of Coda, Outline is a fast, polished wiki with real-time editing and an official MCP server, cloud or self-hosted.',
        watch: 'No formulas or Notion-style databases, a source-available license, and AI answers on Business plans.',
      },
      {
        tool: 'docmost',
        bestFor: 'An open-source collaborative wiki',
        why: 'Docmost is AGPL with real-time collaboration, spaces and comments in its free edition.',
        watch: 'It is a wiki, not a doc-as-app tool, and AI and MCP need a paid license.',
      },
      {
        tool: 'anytype',
        bestFor: 'Private, structured notes',
        why: 'Anytype\'s typed objects, relations and sets cover some of what Coda tables did, local-first and end-to-end encrypted, with an official MCP server through the desktop app.',
        watch: 'Source-available rather than open source, and live co-editing is limited.',
      },
    ],
    chooser: [
      { need: 'Docs plus databases, hosted', pick: 'Notion' },
      { need: 'Team documentation you own', pick: 'tela' },
      { need: 'Databases and boards with an open client', pick: 'AppFlowy' },
      { need: 'A whiteboard in the same space', pick: 'AFFiNE' },
      { need: 'A polished wiki, tables not needed', pick: 'Outline or Docmost' },
    ],
    method: 'We grouped alternatives by what teams actually used Coda for (doc-as-app versus documentation) and included the tools most often considered for each. Facts come from each tool\'s own docs, pricing page and license, and from Superhuman\'s announcement of the rename, checked in December 2026.',
    faqs: [
      {
        q: 'What happened to Coda?',
        a: 'Coda was renamed Superhuman Docs in July 2026, after its parent company Grammarly renamed itself Superhuman. The product and Maker billing carried over; the app now lives at docs.superhuman.com, and old Coda links redirect.',
      },
      {
        q: 'Is there a self-hosted Coda alternative?',
        a: 'For team docs, yes: tela and Docmost are open source and self-host free, and tela has spreadsheets as a page type. Nothing self-hosted fully replaces Coda\'s Packs and buttons.',
      },
      {
        q: 'Does Superhuman Docs (Coda) have an MCP server?',
        a: 'Yes. It reads and writes docs and tables on paid plans; the free plan gets read-only access capped at 30 requests a week.',
      },
    ],
    compare: 'coda',
    related: ['self-hosted-notion', 'affine', 'outline'],
    updated: 'December 20, 2026',
    source: 'Sources: Superhuman\'s "Introducing Superhuman Docs" post and plans page; each tool\'s own docs, pricing page and license (Notion, tela, AppFlowy, AFFiNE, Outline, Docmost, Anytype).',
  },
  {
    slug: 'outline',
    target: 'Outline',
    seoTitle: 'Best Outline alternatives in 2026: 7 self-hosted wikis | tela',
    metaDescription:
      'Seven Outline alternatives compared: tela, Docmost, BookStack, Wiki.js, XWiki, Notion and Confluence. Licenses, self-hosting, AI and MCP for each, and the catch.',
    heading: '7 Outline alternatives in 2026, compared',
    lead: 'Outline is one of the best self-hosted team wikis, so the reasons to look past it are specific: its BSL 1.1 license is source-available rather than open source, there is no free cloud plan, and AI answers sit on Business plans. Here are the alternatives worth comparing, and where each one is weaker.',
    entries: [
      {
        tool: 'tela',
        bestFor: 'Fully open source, with AI in the free core',
        why: 'tela is an AGPL team wiki with a free cloud tier and a free self-hosted core with no seat cap. Answers over your docs cite their sources, agents read and write through a built-in MCP server, Atlas generates docs from your repos, and pages stay canonical markdown that syncs to a folder both ways.',
        watch: 'tela is younger than Outline, with a smaller community and fewer integrations.',
      },
      {
        tool: 'docmost',
        bestFor: 'The closest open-source match',
        why: 'Docmost is AGPL, collaborative in real time in its free edition, and feels close to Outline, with spaces, comments and page history.',
        watch: 'AI, MCP, SSO and page-level permissions need a Business or Enterprise license.',
      },
      {
        tool: 'bookstack',
        bestFor: 'Structured docs with almost no ops',
        why: 'BookStack is MIT-licensed and simple to run, with a clear shelves, books and chapters structure and nothing held back in paid tiers.',
        watch: 'No real-time co-editing, no built-in AI and no official MCP server.',
      },
      {
        tool: 'wikijs',
        bestFor: 'Markdown with Git sync',
        why: 'Wiki.js is an AGPL, markdown-native wiki with Git sync and many authentication options. Version 3 added real-time co-editing and a built-in MCP server.',
        watch: 'Version 3 is a fresh rewrite with an export-and-import upgrade from 2.x, and it has no AI by design.',
      },
      {
        tool: 'xwiki',
        bestFor: 'Enterprise depth, fully open source',
        why: 'XWiki is LGPL, with real-time WYSIWYG editing, fine-grained rights, structured data and an official MCP extension, and a company (XWiki SAS) behind it for support.',
        watch: 'It is heavy to run: Java 21, a servlet container and a relational database.',
      },
      {
        tool: 'notion',
        bestFor: 'Hosted, with databases',
        why: 'If self-hosting was never the point, Notion adds databases and templates on top of docs, with an official MCP server on every plan.',
        watch: 'Cloud only and proprietary.',
      },
      {
        tool: 'confluence',
        bestFor: 'Teams deep in Jira',
        why: 'Confluence integrates with Jira more deeply than anything else here, with mature permissions and governance for large organizations.',
        watch: 'Heavy and proprietary, and self-hosted Data Center reaches end of life in March 2029.',
      },
    ],
    chooser: [
      { need: 'Open source, AI and agents in the free tier', pick: 'tela' },
      { need: 'The most Outline-like open-source editor', pick: 'Docmost' },
      { need: 'Least to operate', pick: 'BookStack' },
      { need: 'Markdown in Git', pick: 'Wiki.js' },
      { need: 'Enterprise features, open source', pick: 'XWiki' },
      { need: 'Hosted is fine', pick: 'Notion, or Confluence for Jira shops' },
    ],
    method: 'We included the wikis most often compared with Outline, self-hostable ones first, plus the two hosted tools teams usually come from. Facts come from each tool\'s own docs, pricing page and license, checked in December 2026.',
    faqs: [
      {
        q: 'Is Outline open source?',
        a: 'No. Outline is source-available under the Business Source License 1.1, which forbids offering it as a commercial document service and converts to Apache 2.0 in 2030. tela, Docmost and Wiki.js are AGPL; BookStack is MIT; XWiki is LGPL.',
      },
      {
        q: 'Does Outline have a free plan?',
        a: 'The self-hosted Community Edition is free, with limited features. The cloud version has a 30-day trial and no free plan; tela has both a free cloud tier and a free self-hosted core.',
      },
      {
        q: 'Does Outline have an MCP server?',
        a: 'Yes, an official one that reads and writes, documented for both cloud and self-hosted setups.',
      },
    ],
    compare: 'outline',
    related: ['bookstack', 'confluence', 'gitbook'],
    updated: 'December 20, 2026',
    source: 'Sources: each tool\'s own docs, pricing page and license (Outline, tela, Docmost, BookStack, Wiki.js, XWiki, Notion, Confluence).',
  },
  {
    slug: 'bookstack',
    target: 'BookStack',
    seoTitle: 'Best BookStack alternatives in 2026: 7 open-source wikis | tela',
    metaDescription:
      'Seven BookStack alternatives compared: tela, Wiki.js, Outline, Docmost, DokuWiki, XWiki and MediaWiki. Live editing, AI, MCP and licenses for each.',
    heading: '7 BookStack alternatives in 2026, compared',
    lead: 'BookStack is a simple, MIT-licensed wiki that is easy to run, and its shelves, books and chapters suit a lot of teams. People look elsewhere when they need what it does not have: real-time co-editing, AI answers, or an MCP server for agents. Each alternative below adds some of that, at some cost.',
    entries: [
      {
        tool: 'tela',
        bestFor: 'Live editing, AI and agents, still open source',
        why: 'tela adds the three things BookStack lacks: real-time co-editing, answers over your docs that cite their sources, and a built-in MCP server agents can write through. It is AGPL and free to self-host for any number of users, keeps pages as canonical markdown, and Atlas generates docs from your repos.',
        watch: 'No shelves, books and chapters: tela organizes pages as nested trees inside spaces.',
      },
      {
        tool: 'wikijs',
        bestFor: 'Markdown with Git sync',
        why: 'Wiki.js is AGPL and markdown-native, can sync content to Git, and since version 3 has real-time co-editing and a built-in MCP server.',
        watch: 'Version 3 is a brand-new rewrite, and it has no AI by design.',
      },
      {
        tool: 'outline',
        bestFor: 'A polished editor',
        why: 'Outline has one of the nicest editors among self-hostable wikis, real-time collaboration and an official MCP server.',
        watch: 'Source-available (BSL 1.1) rather than open source, and AI answers need a Business plan.',
      },
      {
        tool: 'docmost',
        bestFor: 'Collaborative, Confluence-style',
        why: 'Docmost is AGPL with real-time collaboration, spaces and comments in its free edition.',
        watch: 'AI, MCP, SSO and page-level permissions need a paid license.',
      },
      {
        tool: 'dokuwiki',
        bestFor: 'No database at all',
        why: 'DokuWiki keeps pages as plain text files, so backup is copying a folder, and it runs on basic PHP hosting.',
        watch: 'Wiki syntax by default, page locks instead of co-editing, and AI or MCP only through plugins.',
      },
      {
        tool: 'xwiki',
        bestFor: 'Enterprise features',
        why: 'XWiki is LGPL with real-time WYSIWYG editing, fine-grained rights, structured data and an official MCP extension.',
        watch: 'Much heavier to run than BookStack: Java, a servlet container and a database.',
      },
      {
        tool: 'mediawiki',
        bestFor: 'Large, public-style wikis',
        why: 'MediaWiki is the engine behind Wikipedia: proven at huge scale, with a vast extension library.',
        watch: 'Wikitext markup, no real-time co-editing in core, and a heavy admin load for an internal team wiki.',
      },
    ],
    chooser: [
      { need: 'Live editing, AI answers and agents', pick: 'tela' },
      { need: 'Markdown kept in Git', pick: 'Wiki.js' },
      { need: 'The most polished editor', pick: 'Outline' },
      { need: 'No database to run', pick: 'DokuWiki' },
      { need: 'Enterprise depth', pick: 'XWiki' },
      { need: 'A large public wiki', pick: 'MediaWiki' },
    ],
    method: 'We included self-hostable wikis that teams move to from BookStack, focusing on what BookStack lacks. Facts come from each project\'s own docs, release notes and license, checked in December 2026.',
    faqs: [
      {
        q: 'Does BookStack have AI or an MCP server?',
        a: 'Not officially, as of version 26.12. An MCP server has been requested on its tracker, and the maintainer publishes a separate LLM search add-on that the project describes as non-official.',
      },
      {
        q: 'Does BookStack support real-time collaborative editing?',
        a: 'No. Its December 2026 release mentions live collaboration only as an idea. tela, Outline, Docmost, Wiki.js 3 and XWiki all support it.',
      },
      {
        q: 'What is the best open-source BookStack alternative?',
        a: 'For a modern team wiki with AI, tela (AGPL). For a wiki with no database, DokuWiki (GPL). For markdown with Git sync, Wiki.js (AGPL). For enterprise depth, XWiki (LGPL).',
      },
    ],
    compare: 'bookstack',
    related: ['outline', 'confluence', 'gitbook'],
    updated: 'December 20, 2026',
    source: 'Sources: each project\'s own docs, release notes and license (BookStack, tela, Wiki.js, Outline, Docmost, DokuWiki, XWiki, MediaWiki).',
  },
  {
    slug: 'docusaurus',
    target: 'Docusaurus',
    seoTitle: 'Best Docusaurus alternatives in 2026: 7 compared | tela',
    metaDescription:
      'Seven Docusaurus alternatives compared: Starlight, Zensical, VitePress, Mintlify, GitBook, ReadMe and tela. License, self-hosting, AI and MCP for each, and when to pick it.',
    heading: '7 Docusaurus alternatives in 2026, compared',
    lead: 'Docusaurus is a solid, MIT-licensed static site generator for versioned docs. People look elsewhere for one of three reasons: React and a build pipeline feel heavy for the job, non-developers cannot edit without git, or the docs are really internal team knowledge rather than a public site. The right alternative depends on which of those it is.',
    entries: [
      {
        tool: 'starlight',
        bestFor: 'A lighter static docs site, still in git',
        why: 'Starlight is Astro\'s documentation theme: markdown or MDX in your repo, a fast static site with accessible defaults, and Pagefind search that works with no setup and no third-party index. If you like the Docusaurus model but want less JavaScript and less configuration, it is the closest swap.',
        watch: 'It is still 0.x, so its API can change between releases, and editing is still for people comfortable with git.',
      },
      {
        tool: 'zensical',
        bestFor: 'Python teams and Material for MkDocs users',
        why: 'Zensical is the successor from the team behind Material for MkDocs, which is in maintenance mode and reaches end of life on May 5, 2027. It reads an existing mkdocs.yml and can keep the Material look, so it suits teams who prefer YAML config and Python tooling to a React app.',
        watch: 'It is young (0.1.x) and its plugin ecosystem is still catching up. MkDocs itself has had no release since August 2024.',
      },
      {
        tool: 'vitepress',
        bestFor: 'Vue and Vite projects',
        why: 'VitePress is the Vue team\'s static docs generator: markdown in git, very fast builds and a clean default theme. It is the natural fit if your project already uses Vue or Vite.',
        watch: 'The stable 1.x line has had no release since August 2025, while 2.0 has been in alpha since then.',
      },
      {
        tool: 'mintlify',
        bestFor: 'Polished public docs with no build to run',
        why: 'Mintlify keeps MDX in your repo like Docusaurus but hosts and deploys it for you on every push, with a web editor for non-developers, an AI assistant for readers and MCP servers for agents. It is the Docusaurus-without-the-ops option.',
        watch: 'It is proprietary and hosted: self-hosting is Enterprise only, the assistant is billed in credits, and the step from the free plan to Pro is steep.',
      },
      {
        tool: 'gitbook',
        bestFor: 'Docs written by non-developers',
        why: 'GitBook swaps the repo-first workflow for a block editor anyone can use, and can still sync both ways with markdown in GitHub or GitLab. Published sites look good with no theming work.',
        watch: 'The editor is cloud only, pricing is per site plus per user, and its MCP server is read-only.',
      },
      {
        tool: 'readme',
        bestFor: 'Interactive API reference',
        why: 'ReadMe is built around an API explorer: readers try requests against your API straight from docs generated from your OpenAPI spec, with guides alongside.',
        watch: 'Hosted only, and centred on API documentation rather than general docs.',
      },
      {
        tool: 'tela',
        bestFor: 'Internal team docs, not a public site',
        why: 'If what you keep in Docusaurus is really internal (runbooks, architecture, onboarding), a static site is the wrong shape: every edit is a pull request and a deploy. tela is a team wiki where a page is live when you save it, anyone edits in the browser, agents read and write over MCP, and Atlas drafts docs from your repos. Pages are still markdown, mountable as a folder that syncs both ways, and a space can be published to the open web.',
        watch: 'tela is not a docs-site generator: no versioned docs, no i18n, no React components in pages. For a public library or product docs site, the tools above fit better.',
      },
    ],
    chooser: [
      { need: 'Keep docs in git, with less weight', pick: 'Starlight' },
      { need: 'Already on MkDocs or Material for MkDocs', pick: 'Zensical' },
      { need: 'A Vue or Vite project', pick: 'VitePress' },
      { need: 'Public product docs without running a build', pick: 'Mintlify or GitBook' },
      { need: 'API reference with a try-it console', pick: 'ReadMe' },
      { need: 'Internal docs the whole team edits', pick: 'tela' },
    ],
    method: 'We started from what people searching for Docusaurus alternatives usually need (a docs site, often public, kept in git) and included the tools that do that job well, plus one for the internal-docs case. Facts come from each project\'s own docs, pricing page, license file and release history, checked in December 2026. Open-source tools come first.',
    faqs: [
      {
        q: 'What is the best free alternative to Docusaurus?',
        a: 'Starlight, Zensical and VitePress are all free, MIT-licensed static site generators. Starlight is the closest in spirit; Zensical suits teams coming from MkDocs. For internal team docs rather than a public site, tela is free to self-host.',
      },
      {
        q: 'Is there a Docusaurus alternative without a build step?',
        a: 'Hosted platforms like Mintlify and GitBook deploy for you, so you never run a build yourself. tela has no build at all: a page is live the moment you save it.',
      },
      {
        q: 'Is MkDocs still maintained?',
        a: 'MkDocs itself has had no release since August 2024, and Material for MkDocs is in maintenance mode until its end of life on May 5, 2027. Its team now builds Zensical, which reads existing mkdocs.yml files.',
      },
      {
        q: 'Does Docusaurus have AI search?',
        a: 'Not built in. Docusaurus supports Algolia DocSearch, which offers Ask AI, but that needs an Algolia index and assistant set up on Algolia\'s side.',
      },
    ],
    compare: 'docusaurus',
    related: ['gitbook', 'confluence'],
    updated: 'December 20, 2026',
    source: 'Sources: each tool\'s own docs, pricing page, GitHub license and release history (Docusaurus, Starlight, Zensical, Material for MkDocs, MkDocs, VitePress, Mintlify, GitBook, ReadMe).',
  },
  {
    slug: 'affine',
    target: 'AFFiNE',
    seoTitle: 'Best AFFiNE alternatives in 2026: 7 compared | tela',
    metaDescription:
      'Seven AFFiNE alternatives compared: AppFlowy, Notion, Anytype, Obsidian, Logseq, SiYuan and tela. Licenses, self-host seat limits, AI and MCP, and what each is worse at.',
    heading: '7 AFFiNE alternatives in 2026, compared',
    lead: 'AFFiNE combines docs, databases and a whiteboard in one workspace. The reasons people look past it are usually specific: the self-host server is source-available and capped at 10 seats per workspace without a license, its MCP write tools are not generally available, or they need a team wiki rather than a canvas. Here is what else is worth a look, and the catch with each.',
    entries: [
      {
        tool: 'appflowy',
        bestFor: 'A Notion-style app with an open client',
        why: 'AppFlowy is the most direct alternative: docs plus grids, boards and calendars, a native Flutter app on desktop and mobile, an AGPL client and a local AI option.',
        watch: 'Its maintained self-host server is a closed commercial build whose free tier is one seat (web only), and its MCP server needs a paid self-host license.',
      },
      {
        tool: 'notion',
        bestFor: 'The most polished hosted workspace',
        why: 'If self-hosting is not the reason you looked at AFFiNE, Notion is the mature version of the same idea: docs, databases, templates and the largest ecosystem, plus an official MCP server that reads and writes on every plan.',
        watch: 'Cloud only and proprietary. Notion AI past the trial needs the Business plan or above.',
      },
      {
        tool: 'anytype',
        bestFor: 'Private, end-to-end encrypted knowledge',
        why: 'Anytype is local-first and end-to-end encrypted, with typed objects and relations instead of pages, and an official MCP server that reads and writes through the desktop app.',
        watch: 'Its license is source-available, and the self-hosted sync network is described by Anytype as for personal use or testing. Live co-editing is limited.',
      },
      {
        tool: 'obsidian',
        bestFor: 'One person\'s notes as plain files',
        why: 'For personal knowledge work, Obsidian keeps everything as plain markdown files on your disk, with a huge plugin library and graph view.',
        watch: 'It is closed source, has no live co-editing or permissions, and shared vaults through Sync top out at small teams.',
      },
      {
        tool: 'logseq',
        bestFor: 'An open-source outliner',
        why: 'Logseq is an AGPL outliner with block references, daily journals and queries, and its desktop app now includes a local MCP server with write tools.',
        watch: 'The markdown-files version is maintenance-only, and the 2.0 database version and its sync are still in beta.',
      },
      {
        tool: 'siyuan',
        bestFor: 'A self-hosted personal knowledge base',
        why: 'SiYuan is AGPL, self-hostable from an official Docker image, block-based with references, and ships an AI agent and an MCP server that work with your own model provider.',
        watch: 'It is built for one person: there is no real-time co-editing for a team.',
      },
      {
        tool: 'tela',
        bestFor: 'A team wiki with no seat cap',
        why: 'If you were self-hosting AFFiNE for a team\'s docs, tela is an open-source (AGPL) team wiki with no seat cap in its free core: real-time co-editing, roles, pages kept as canonical markdown, cited answers over your docs, and a read-and-write MCP server. Spreadsheets, decks and diagrams are page types.',
        watch: 'No infinite whiteboard canvas, and no Notion-style relational databases. tela is a wiki, so for visual brainstorming AFFiNE or a whiteboard tool is the better fit.',
      },
    ],
    chooser: [
      { need: 'The closest app, with an open client', pick: 'AppFlowy' },
      { need: 'Hosted and polished, self-hosting not required', pick: 'Notion' },
      { need: 'Encrypted, local-first, private', pick: 'Anytype' },
      { need: 'Personal notes as plain files', pick: 'Obsidian or Logseq' },
      { need: 'Self-hosted personal knowledge base', pick: 'SiYuan' },
      { need: 'Team docs, self-hosted, no seat cap', pick: 'tela' },
    ],
    method: 'We picked tools people weigh against AFFiNE: Notion-style workspaces, local-first note apps and self-hostable wikis. Facts come from each project\'s own docs, pricing page, license files and release notes, checked in December 2026.',
    faqs: [
      {
        q: 'Is AFFiNE open source?',
        a: 'Partly. The client and most packages are MIT, but the self-host server is under AFFiNE\'s own Enterprise Edition license, which is source-available rather than open source, and a self-hosted workspace is capped at 10 seats without a Team license.',
      },
      {
        q: 'What is the best open-source alternative to AFFiNE?',
        a: 'For personal notes, Logseq and SiYuan are AGPL. For a team, tela is AGPL with no seat cap in its free core. AppFlowy\'s client is AGPL, but its maintained self-host server is closed source.',
      },
      {
        q: 'Does AFFiNE have an MCP server?',
        a: 'Yes, built in. It is read-only by default; its write tools are limited to development and canary builds for now.',
      },
    ],
    compare: 'affine',
    related: ['self-hosted-notion', 'coda'],
    updated: 'December 20, 2026',
    source: 'Sources: each tool\'s own docs, pricing page, license files and release notes (AFFiNE, AppFlowy, Notion, Anytype, Obsidian, Logseq, SiYuan).',
  },
];
