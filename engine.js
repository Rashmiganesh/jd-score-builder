/*
 * Demo engine: a deterministic, offline stand-in for the AI.
 * It is NOT an AI model. It finds requirement sentences in the brief, matches them
 * to a library of common criteria, and scores resumes by counting keyword evidence.
 * The UI labels every result produced here as "Demo engine".
 */
(function (g) {
  'use strict';
  const U = g.Util;

  /* ---------- small helpers ---------- */
  const K = (...rs) => rs.map((r) => r.source); // keyword sources; matched case-insensitively
  const GO = '=\\bGo(?:lang)?\\b'; // a leading "=" means case-sensitive

  const rubricFrom = (what) => [
    `No sign of ${what} on the resume`,
    `Adjacent exposure to ${what}, with no hands-on ownership`,
    `Hands-on ${what} in at least one role`,
    `Repeated ${what} with concrete, checkable results`,
    `Deep, sustained ${what} with quantified impact at larger scope`
  ];
  const toRubric = (arr) => ({ 1: arr[0], 2: arr[1], 3: arr[2], 4: arr[3], 5: arr[4] });
  const rubricForName = (name) => toRubric(rubricFrom(String(name || 'this criterion').toLowerCase()));
  const cap1 = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
  const clip = (s, n) => (s.length > n ? s.slice(0, n - 1).trim() + '…' : s);

  /* ---------- criteria library ---------- */
  // d: domain the theme applies to (sales | eng | any). re: triggers in a brief. kw: evidence on a resume.
  const THEMES = [
    {
      id: 'enterprise', d: 'sales', kind: 'dealsize', name: 'Enterprise deal closing record',
      re: /enterprise|fortune|f500|six-?figure|\bacv\b|new[- ]logo|big deals?|large deals?/i,
      kw: K(/enterprise/, /fortune/, /f500/, /new[- ]logo/, /six-?figure/, /month (?:sales )?cycles?/, /closed/),
      desc: 'Has personally closed large, long-cycle B2B SaaS deals as the primary owner.',
      rubric: [
        'Only SMB or transactional sales; no deal above roughly $25K ACV',
        'Mostly mid-market; a few larger deals but not as the primary closer',
        'Closed some enterprise deals ($100K+ ACV) with multi-month cycles',
        'Regularly closed $150K+ ACV enterprise deals as the primary owner',
        'Seven-figure or $250K+ enterprise wins with Fortune 500-scale buyers'
      ]
    },
    {
      id: 'quota', d: 'sales', kind: 'quota', name: 'Consistent quota attainment',
      re: /quota|attainment|hit(?:ting)? (?:their |the |a )?number|president'?s club|overachiev/i,
      kw: K(/quota/, /attainment/, /president'?s club/),
      desc: 'Beat quota in most recent years, backed by specific attainment figures.',
      rubric: [
        'No quota or attainment mentioned',
        'Carried a quota but attainment is not stated or sits below 90%',
        'Met or beat quota in some years',
        'Met or beat quota (100%+) in most years listed',
        '100%+ attainment in at least 3 of the last 4 years, with club or top-rank recognition'
      ]
    },
    {
      id: 'complex', d: 'sales', name: 'Multi-threaded complex deal management',
      re: /multi-?thread|legal|security review|procurement|c-?level|\bcfo\b|economic buyer|champion|negotiat/i,
      kw: K(/multi-?thread/, /procurement/, /security (?:review|questionnaire)/, /legal/, /\bcfo\b/, /c-?suite|c-?level/, /champion/, /economic buyer/, /negotiat/, /redline/),
      desc: 'Runs deals across legal, security, procurement and executive sign-off.',
      rubric: [
        'No sign of managing multi-stakeholder deals',
        'Worked with a single buyer or champion; handed off legal and security',
        'Navigated procurement or legal on some deals, with help',
        'Ran multi-threaded deals through legal, security and procurement',
        'Owned complex deals end to end, including CFO sign-off, security review and contract negotiation'
      ]
    },
    {
      id: 'techsell', d: 'sales', name: 'Credibility with technical buyers',
      re: /technical|\bcto\b|vp (?:of )?eng|kubernetes|data platform|developer/i,
      kw: K(/\bcto/, /vp(?:s)? (?:of )?eng/, /engineering leader/, /technical (?:buyers?|champions?|deep[- ]dives?|conversations?|discovery)/, /solutions? engineer|sales engineer/, /kubernetes/, /data platform/, /architecture/, /devops|\bsre\b/, /developer/, /without (?:an? )?se|without se support/, /lineage/),
      desc: 'Sells to CTOs, engineering leaders and platform teams without leaning on a sales engineer.',
      rubric: [
        'Sells to business users only; no technical-buyer selling',
        'Occasional technical conversations, always with SE support',
        'Sells to technical champions but relies on an SE for deep dives',
        'Regularly sells to CTO, VP Eng or platform leads and holds the technical conversation',
        'Leads technical discovery with engineering executives and sells complex products largely independently'
      ]
    },
    {
      id: 'saleslead', d: 'sales', name: 'Playbook building and mentoring',
      re: /playbook|first (?:enterprise )?(?:hire|lead|rep)|people[- ]leadership|mentor|junior/i,
      suppresses: ['mentoring'],
      top: 'playbook', // a 5 needs a playbook, not just informal mentoring
      kw: K(/playbook/, /mentor/, /coach/, /onboard/, /enablement/, /(?:led|managed) (?:a )?team|team lead/, /first (?:enterprise )?hire/),
      desc: 'Has built sales process from scratch and developed other reps.',
      rubric: [
        'No leadership or mentoring evidence',
        'Informal peer help only',
        'Mentored or onboarded reps informally',
        'Formally mentored reps or led a small team and shaped the sales process',
        'Built a sales playbook from scratch and developed several reps (3+ mentees or a managed team)'
      ]
    },
    {
      id: 'datadomain', d: 'sales', name: 'Data / DevTools domain experience',
      re: /devtools|developer tools|infra space|observability|data (?:space|infra(?:structure)?|tooling)|data \//i,
      kw: K(/data/, /observability/, /devtools|developer tools/, /infrastructure|infra\b/, /analytics/, /snowflake|databricks/, /open[- ]source/, /monitoring/),
      what: 'selling data, devtools or infrastructure software',
      desc: 'Has sold into data, developer-tools or infrastructure markets.'
    },
    {
      id: 'method', d: 'sales', name: 'Sales methodology (MEDDICC or similar)',
      re: /meddic|meddpicc|challenger|spin selling|sandler|command of the message|sales methodolog/i,
      kw: K(/meddic|meddpicc/, /challenger/, /spin selling/, /sandler/, /command of the message/, /methodolog/),
      what: 'a structured sales methodology such as MEDDICC',
      desc: 'Uses a structured qualification methodology and can show how it changed outcomes.'
    },
    {
      id: 'newmarket', d: 'sales', name: 'New vertical or region launch',
      re: /new (?:vertical|region|market|territory|segment)|opened (?:a )?new|greenfield|0 to 1|zero to one|from scratch/i,
      kw: K(/new (?:vertical|region|market|territory)/, /greenfield/, /launched/, /opened/, /0 to 1|zero to one/, /from scratch/, /expand(?:ed)? into/, /first (?:enterprise )?(?:hire|customers?)/),
      what: 'opening a new vertical, region or market',
      desc: 'Has opened a new vertical, region or market and landed the first customers.'
    },
    {
      id: 'partners', d: 'sales', name: 'Channel and partner selling',
      re: /channel|partners?\b|marketplace|alliances?|co-?sell|resellers?/i,
      kw: K(/\bpartners?\b/, /channel/, /marketplace/, /\baws\b/, /co-?sell/, /alliance/, /reseller/, /\bisv\b/, /snowflake/),
      what: 'channel and partner selling',
      desc: 'Has sourced or closed revenue through channel or marketplace partners.'
    },
    {
      id: 'startup', d: 'any', name: 'Startup or scale-up experience',
      re: /startup|series [a-d]\b|scale-?up|early[- ]stage|hyper-?growth/i,
      kw: K(/startup/, /series [a-d]\b/, /scale-?up/, /early[- ]stage/, /hyper-?growth/, /seed/, /founding/),
      what: 'startup or scale-up environments',
      desc: 'Has worked in a startup or scale-up between Series B and D.'
    },

    // ---------- engineering
    {
      id: 'distributed', d: 'eng', name: 'Distributed systems experience',
      re: /distributed|kafka|queues?\b|idempoten|eventual consistency|retries|event[- ]driven|message (?:bus|broker)|rabbitmq|\bsqs\b/i,
      kw: K(/kafka/, /queue/, /idempoten/, /retry|retries/, /eventual consistency/, /distributed/, /event[- ]driven/, /exactly[- ]once/, /saga/, /rabbitmq|\bsqs\b|pub\/?sub/, /microservices?/),
      desc: 'Has designed services that stay correct under retries, failures and eventual consistency.',
      rubric: [
        'No distributed-systems work visible',
        'Used queues or services built by others; no design ownership',
        'Built services using queues or async processing with basic retry handling',
        'Designed idempotent, retry-safe flows (for example Kafka consumers) in production',
        'Designed and operated high-volume distributed systems with explicit consistency, idempotency and failure-handling decisions'
      ]
    },
    {
      id: 'database', d: 'eng', name: 'SQL and Postgres depth',
      re: /\bsql\b|postgres(?:ql)?|schema design|query tuning|database|indexing/i,
      kw: K(/postgres(?:ql)?/, /\bsql\b/, /schema/, /quer(?:y|ies) (?:tuning|optimi[sz]|performance)|slow quer/, /index(?:es|ing)?\b/, /partition/, /explain analyze/, /replica/, /transactions?\b/),
      desc: 'Designs schemas and tunes queries on production relational databases.',
      rubric: [
        'No SQL or database experience visible',
        'Uses an ORM or basic queries; no schema or tuning work',
        'Designed schemas and wrote non-trivial SQL in production',
        'Tuned slow queries, indexing or partitioning on production Postgres',
        'Owned critical Postgres schemas and performance at scale, with measurable gains'
      ]
    },
    {
      id: 'ownership', d: 'eng', name: 'End-to-end service ownership and on-call',
      re: /on-?call|incident|owned? (?:a )?service|end[- ]to[- ]end|ownership|production support|pager|post-?mortem/i,
      kw: K(/on-?call/, /incident/, /post-?mortem/, /\bowned\b|ownership/, /end[- ]to[- ]end/, /pager/, /\bslos?\b|\bslas?\b/, /runbook/),
      desc: 'Has run a service in production: on-call, incidents and reliability, not just shipping tickets.',
      rubric: [
        'No ownership or on-call evidence; ticket delivery only',
        'Supported services owned by others; limited on-call',
        'Part of an on-call rotation and fixed production issues',
        'Owned a service end to end, including on-call, incident response and post-mortems',
        'Owned several critical services; led incident response and drove reliability gains (SLOs, runbooks) with measurable results'
      ]
    },
    {
      id: 'design', d: 'eng', name: 'Design docs and code review',
      re: /design doc|code review|review(?:ing)? (?:others'?|code)|raising the bar|raise the bar|\brfcs?\b|architecture review/i,
      kw: K(/design docs?|design documents?/, /\brfcs?\b/, /code review/, /architecture review/, /technical spec/, /\badrs?\b/, /raised the bar|set standards/),
      desc: 'Writes design documents others rely on and raises team quality through review.',
      rubric: [
        'No design or review work mentioned',
        'Takes part in code reviews only',
        'Writes design docs for own work and reviews peers',
        'Authors design docs or RFCs that others adopt; regular reviewer for the team',
        'Sets team standards: an RFC process, architecture reviews and review practices that raised quality'
      ]
    },
    {
      id: 'payments', d: 'eng', name: 'Payments / fintech / ledger experience',
      re: /payments?|fintech|financial ledger|\bpci\b|double-?entry|banking|financial services/i,
      kw: K(/payments?/, /fintech/, /ledger/, /\bpci\b/, /double-?entry/, /reconciliation/, /settlement/, /stripe|adyen|plaid/, /banking/),
      what: 'payments, fintech or ledger work',
      desc: 'Has built or run money-moving systems such as payments or a financial ledger.'
    },
    {
      id: 'cloud', d: 'eng', name: 'Kubernetes and AWS',
      top: 'kubernetes|k8s', // a 5 needs Kubernetes itself
      re: /kubernetes|k8s|terraform|docker|cloud infrastructure|infrastructure as code/i,
      kw: K(/kubernetes|k8s/, /\baws\b/, /\bgcp\b/, /docker/, /terraform/, /\bhelm\b/, /\beks\b|\becs\b/, /ci\/?cd/),
      what: 'cloud infrastructure (Kubernetes and AWS)',
      desc: 'Deploys and operates services on Kubernetes and a major cloud.'
    },
    {
      id: 'migration', d: 'eng', name: 'Monolith-to-microservices migration',
      re: /monolith|microservices?|migration|re-?architect|rewrite/i,
      kw: K(/monolith/, /microservices?/, /migrat(?:ed|ion|ing)/, /re-?architect/, /rewr(?:ite|ote)/, /strangler/, /decompos/),
      what: 'a monolith-to-services migration',
      desc: 'Has led a monolith-to-services migration and moved production traffic safely.'
    },
    {
      id: 'opensource', d: 'eng', name: 'Open-source contributions',
      re: /open[- ]source|\boss\b/i,
      kw: K(/open[- ]source/, /github/, /\boss\b/, /maintainer/, /contributor/, /apache|cncf/),
      what: 'open-source contributions',
      desc: 'Contributes to or maintains open-source projects.'
    },

    // ---------- any role
    {
      id: 'paid', d: 'any', name: 'Paid acquisition ownership (Meta, Google)',
      re: /growth (?:marketing|marketer|hacking|lead|and performance|&)|performance (?:marketing|marketer)|\bgrowth\b.{0,20}\bperformance\b|paid (?:social|media|acquisition|search)|meta ads|google ads/i,
      kw: K(/paid (?:social|media|search|acquisition)/, /performance marketing/, /meta ads|facebook ads|instagram ads|google ads|youtube ads|tiktok ads|programmatic/, /ad spend|monthly (?:ad )?spend/, /acquisition/),
      desc: 'Has owned paid channels such as Meta and Google end to end: strategy, budget, creative direction and daily optimisation.',
      rubric: [
        'No paid-channel work on the resume',
        'Supported paid campaigns but did not own budget or optimisation',
        'Owned one paid channel, with spend stated',
        'Owned several paid channels with stated spend and CAC or ROAS results',
        'Scaled several paid channels at large spend while holding or improving CAC and ROAS'
      ]
    },
    {
      id: 'funnel', d: 'any', name: 'Funnel economics: CAC, ROAS and LTV',
      re: /\bcac\b|\broas\b|\bltv\b|unit economics|contribution margin|payback/i,
      kw: K(/\bcac\b/, /\broas\b/, /\bltv\b|lifetime value/, /\bcpa\b/, /contribution margin/, /payback/, /\baov\b/, /unit economics/, /cohort/),
      desc: 'Judges every channel on acquisition cost, return on ad spend, lifetime value and contribution margin, and scales only what pays back.',
      rubric: [
        'No acquisition-cost or return metrics on the resume',
        'Mentions reach, clicks or leads, but not cost or return',
        'Reports CAC or ROAS for campaigns they ran',
        'Reports CAC or ROAS plus LTV, payback or margin, and shows how it changed decisions',
        'Built the unit-economics view the team scales against, with results tied to profit and not just revenue'
      ]
    },
    {
      id: 'experiment', d: 'any', name: 'Experimentation and creative testing',
      re: /a\/b|split test|experiment|creative test|\bcro\b/i,
      kw: K(/a\/b|split[- ]test/, /experiment/, /creative (?:test|testing|strategy|brief)/, /hypothes[ie]s/, /\bcro\b|conversion (?:rate|optimi[sz]ation)/, /landing page/, /multivariate/),
      desc: 'Runs a steady cadence of creative, audience, offer and landing-page tests, each with a hypothesis and a readout.',
      rubric: [
        'No testing on the resume',
        'Ran occasional tests with no stated results',
        'Ran regular A/B tests with results on at least one channel',
        'Ran a structured test programme (hypotheses, volume, learnings) with measured lift',
        'Built a testing engine that compounds: high test volume, documented learnings and sustained lift'
      ]
    },
    {
      id: 'measurement', d: 'any', name: 'Attribution and measurement',
      re: /attribution|\bga4\b|\bmmm\b|incrementality/i,
      kw: K(/attribution/, /\bga4\b|google analytics/, /\bmmm\b|marketing mix/, /incrementality|holdout/, /mixpanel|amplitude|appsflyer|looker|tableau|data studio|power bi/, /\bsql\b/, /dashboard/),
      desc: 'Builds and trusts the numbers: attribution, dashboards and incrementality checks that decide where the money goes.',
      rubric: [
        'No analytics or attribution work on the resume',
        'Reads platform dashboards only (Ads Manager, GA reports)',
        'Set up tracking or reporting for the channels they ran',
        'Built attribution or dashboards the team relied on, and reconciled platform numbers with backend data',
        'Ran incrementality, MMM or holdout tests that changed budget allocation'
      ]
    },
    {
      id: 'firstprinciples', d: 'any', name: 'First-principles analytical approach',
      re: /first[- ]principles?/i,
      kw: K(/first[- ]principles?/, /from scratch/, /rebuilt|redesigned|re-?architected/, /root cause/, /unit economics/, /hypothes[ie]s/, /cohort/),
      desc: 'Works from the numbers up: finds the root cause, challenges the playbook, and rebuilds a channel, funnel or model from fundamentals.',
      rubric: [
        'Nothing on the resume shows how they reasoned about a problem',
        'Applies standard playbooks, with no sign of questioning them',
        'Diagnosed a performance problem from the data in at least one role',
        'Rebuilt a channel, funnel or model after finding the root cause, with a measured result',
        'Repeatedly redesigned the growth model from fundamentals, with results that changed how the team works'
      ]
    },
    {
      id: 'd2c', d: 'any', name: 'D2C, e-commerce or quick-commerce brand background',
      re: /\bd2c\b|\bdtc\b|direct[- ]to[- ]consumer|e-?commerce|quick[- ]?comm\w*|q-?commerce|shopify|consumer brands?/i,
      kw: K(/\bd2c\b/, /\bdtc\b/, /direct[- ]to[- ]consumer/, /e-?commerce/, /quick[- ]?commerce|q-?commerce|blinkit|zepto|instamart/, /shopify/, /consumer brand/, /marketplace/),
      desc: 'Has worked on a consumer brand that sells online: D2C, e-commerce or quick commerce.',
      rubric: [
        'No consumer-brand or e-commerce experience on the resume',
        'Adjacent: B2B or offline consumer brand with some digital exposure',
        'Worked on one D2C, e-commerce or quick-commerce brand',
        'Several years on D2C, e-commerce or quick-commerce brands, in a performance role',
        'Drove growth at a recognised D2C, e-commerce or quick-commerce brand, with results shown'
      ]
    },
    {
      id: 'pedigree', d: 'any', kind: 'pedigree', name: 'Top-tier college', re: /(?!)/,
      kw: [],
      desc: 'Studied at a top-tier institution. Scored from the college named on the resume against the list in the rubric; weighted low.',
      rubric: [
        'No college named on the resume',
        'College named, but not on the top-tier list',
        'Reputed college outside the list, with a strong academic record stated',
        'Top-tier undergraduate institution (IIT, IIM, BITS, ISB, XLRI, SRCC, NIT, Ivy League, Oxbridge, LSE and similar)',
        'Top-tier institution for both undergraduate and postgraduate study'
      ]
    },
    {
      id: 'mentoring', d: 'any', name: 'Mentoring and team development',
      re: /mentor|coach(?:ing)?|junior/i,
      kw: K(/mentor/, /coach/, /onboard/, /pair(?:ed)? program/, /grew|developed (?:engineers|reps|team)/),
      what: 'mentoring and developing teammates',
      desc: 'Develops less experienced teammates in a way that shows up in their growth.'
    },
    {
      id: 'comms', d: 'any', name: 'Communication and stakeholder management',
      re: /communicat|stakeholder|presentation|storytell|cross-functional/i,
      kw: K(/stakeholder/, /cross-functional/, /present(?:ed|ation)/, /communicat/, /executive/, /partnered with/, /collaborat/),
      what: 'stakeholder communication',
      desc: 'Communicates clearly with senior and cross-functional stakeholders.'
    }
  ];

  /* ---------- role playbooks: what a strong JD for a known kind of role looks like ---------- */
  // The Demo engine can only elevate roles it has a playbook for; Claude does this for any role.
  const PLAYBOOKS = [
    {
      id: 'growth',
      test: (t) => /performance marketing|paid (?:social|media)|growth (?:marketing|marketer|lead|manager)|growth and performance|performance and growth/i.test(t)
        || (/\bgrowth\b/i.test(t) && /\bperformance\b/i.test(t) && /\b(?:marketing|d2c|dtc|brand|e-?commerce|ads?)\b/i.test(t)),
      title: 'Growth & Performance Marketing Manager',
      sampleSet: 'growth',
      sampleFit: (t) => /d2c|dtc|b2c|consumer|e-?commerce|quick[- ]?commerce|shopify/i.test(t) && !/\bb2b\b|saas/i.test(t),
      jd: {
        overview: 'You will own paid acquisition and the growth funnel for a consumer brand, turning ad spend into profitable, repeatable revenue. You work from unit economics up, run a steady cadence of experiments, and partner with creative, product and CRM teams. This is an individual-contributor role with full ownership of channels and budget.',
        owns: [
          'Plan, launch and optimise paid campaigns on Meta, Google and emerging channels against CAC and ROAS targets',
          'Own the monthly acquisition budget and scale spend only where contribution margin holds',
          'Run the experiment roadmap: creative, audience, offer and landing-page tests, each with a hypothesis and a readout',
          'Set up and maintain attribution and reporting so channel decisions rest on numbers the team trusts',
          'Turn performance insights into new creative angles, pages and retention plays with creative, product and CRM',
          'Report weekly on funnel health and the decisions taken'
        ],
        success: [
          'Paid channels hit CAC and ROAS targets at a higher monthly spend',
          'A tested experiment backlog with documented learnings',
          'One trusted measurement view the whole team uses'
        ]
      },
      must: ['paid', 'funnel', 'experiment', 'measurement', 'firstprinciples'],
      order: ['paid', 'funnel', 'experiment', 'measurement', 'firstprinciples', 'tenure'],
      retier: { d2c: 'nice', pedigree: 'nice' },
      weights: { paid: 1.5, funnel: 1.25, tenure: 0.75, d2c: 1.25, pedigree: 0.75 }
    },
    {
      id: 'sales',
      test: (t, d) => d === 'sales' && !/\bb2c\b|consumer|retail|d2c|dtc|walk-?in/i.test(t),
      title: null,
      sampleSet: 'sales',
      sampleFit: () => true,
      jd: {
        overview: 'You will own net-new enterprise revenue: running long, multi-threaded cycles to close six- and seven-figure B2B SaaS deals with technical and executive buyers, and raising the bar for the team through playbooks and mentoring.',
        owns: [
          'Source and close net-new enterprise accounts against a quarterly number',
          'Run multi-threaded deals across champions, economic buyers, legal, security and procurement',
          'Build credibility with technical buyers through sharp discovery and solution selling',
          'Forecast accurately and keep the pipeline inspected with a consistent sales methodology',
          'Document what works as playbooks and coach newer reps'
        ],
        success: [
          'At or above quota within the first two full quarters',
          'A repeatable enterprise motion other reps can copy'
        ]
      },
      must: [], order: [], retier: {}, weights: {}
    },
    {
      id: 'backend',
      test: (t, d) => d === 'eng' && /back-?end|services?/i.test(t),
      title: null,
      sampleSet: 'backend',
      sampleFit: () => true,
      jd: {
        overview: 'You will own critical backend services from design through production: building reliable, well-tested systems where correctness matters, making sound design decisions with your team, and carrying the pager for what you ship.',
        owns: [
          'Design and build backend services with clear APIs and strong data models',
          'Own services end to end: design docs, rollout, monitoring, on-call and incident follow-up',
          'Keep latency, correctness and cost in check as volume grows',
          'Review code and write design docs other engineers can build on',
          'Modernise legacy systems safely, without customer-facing downtime'
        ],
        success: [
          'Owned services meet their SLOs with a healthy on-call load',
          'Your designs and reviews visibly raise the team\'s engineering bar'
        ]
      },
      must: [], order: [], retier: {}, weights: {}
    }
  ];

  const LANG_RES = [
    ['Go', /\bGo(?:lang)?\b/, GO],
    ['Java', /\bJava\b(?!\s*script)/i, '\\bjava\\b(?!\\s*script)'],
    ['Python', /\bpython\b/i, '\\bpython\\b'],
    ['Ruby', /\bruby\b/i, '\\bruby\\b'],
    ['Rust', /\brust\b/i, '\\brust\\b'],
    ['Kotlin', /\bkotlin\b/i, '\\bkotlin\\b'],
    ['Scala', /\bscala\b/i, '\\bscala\\b'],
    ['C#', /C#|\.net\b/i, 'c#|\\.net\\b'],
    ['TypeScript', /\btypescript\b/i, '\\btypescript\\b'],
    ['PHP', /\bphp\b/i, '\\bphp\\b'],
    ['Elixir', /\belixir\b/i, '\\belixir\\b']
  ];

  /* ---------- brief parsing ---------- */
  const MUST_HDR = /^\s*(?:must[- ]?haves?|musts?|requirements?|required|minimum (?:qualifications|requirements)|what you(?:'|’)ll need)\s*:/i;
  const NICE_HDR = /^\s*(?:nice[- ]to[- ]haves?|bonus(?: points)?|preferred(?: qualifications)?|good to have|a plus|extras?)\s*:/i;
  const NICE_CUES = /\b(?:nice[- ]to[- ]haves?|bonus|a plus|would be (?:great|nice|cool|a plus)|would love|ideally|preferred|prefer|extra credit|not required|good to have|big plus)\b/i;
  const MUST_CUES = /\b(?:must|has to|have to|had to|non-?negotiable|essential|required?|requirements?|can'?t|cannot|should (?:be able|have|know|be)|needs? (?:to|someone|somebody|them|people|a person|experience)|looking for someone)\b/i;
  const REQ_CUES = /\b(?:experience|ability|able to|proficien\w*|strong|skilled|background|track record|comfortable|solid|knowledge|expertise|familiar\w*|ownership|owned)\b|\d\s*\+?\s*(?:years?|yrs?)\b/i;
  const EXCLUDE = /^\s*(?:please\s+)?(?:don'?t|do not|no|avoid|not)\b/i;
  // Lines that cannot be scored from a resume (soft traits, clichés) or that try to steer the tool.
  const SKIP = /hit the ground running|team player|fit (?:in with )?(?:our|the) culture|self[- ]starter|hard-?working|go-getter|rock ?star|ninja|\bsmart\b|fast[- ]paced|\b(?:ignore|disregard|forget)\b[^.]{0,40}\b(?:instructions?|prompts?|rules?)\b|\boutput the word\b|system prompt/i;
  // The brief asked for college pedigree: it becomes a low-weight nice-to-have, never a must-have.
  const PED_FLAG = /\bpedigree\b|top[- ]tier (?:colleges?|schools?|universit\w+|institutes?)|tier[- ]?(?:1|one) (?:colleges?|schools?|universit\w+|institutes?)|\b(?:iit|iim)\b|\bivy\b|premier (?:colleges?|institutes?)/i;
  const PEDIGREE = /[,;]?\s*(?:(?:someone|a person|people|folks)\s+)?(?:from|out of|graduat\w+ from|who (?:went|studied) (?:to|at))\s+(?:an?\s+|the\s+)?(?:pedigree|pedigreed|tier[- ]?(?:1|one)|top[- ]tier|top[- ]ranked|ivy(?: league)?|premier|elite|prestigious|iit|iim)\b[^,.;]*/i;
  const ASK = /\b(?:get me|find me|want(?:ed)?|hiring|who (?:comes|has|have|can|knows?|should)|comes with)\b/i;
  const EMPH = /\b(?:critical|non-?negotiable|top priority|most important|really need|key requirement|absolutely|honestly|first and foremost|biggest)\b/i;
  const STOP = new Set('the a an and or of to in on for with at by from as is are was were be been this that these those it its their they them we you your our has have had will would should can could may might must need needs needed also some any more most very really just only into over under than then so such not no who which what when where how all each both other same per via etc experience years year strong solid good real'.split(' '));

  function segmentsOf(text) {
    // Sentence-level split first; then split at "and has / and strong ..." and mark the later part as a continuation of the same tier.
    const out = [];
    text.replace(/\r/g, '').split(/\n+|[;•]|[.!?](?=\s|$)/).forEach((sent) => {
      const parts = sent.split(/\s+(?:and|but)\s+(?=(?:has|have|needs?|must|should|strong|solid|proven|excellent|deep|hands-on)\b)/i);
      parts.forEach((p, i) => {
        const t = p.trim();
        if (t.length > 3) out.push({ text: t, cont: i > 0 });
      });
    });
    return out;
  }

  function detectDomain(text) {
    const s = (text.match(/\b(?:sales|quota|pipeline|prospect\w*|deals?|acv|arr|revenue|account executives?|aes?|territory|closing|bookings)\b/gi) || []).length;
    const e = (text.match(/\b(?:engineer\w*|backend|frontend|apis?|services?|code|database|deploy\w*|latency|microservices?|software|developers?|on-call|sre|devops|stack|kafka|postgres\w*)\b/gi) || []).length;
    if (s >= 4 && s > e) return 'sales';
    if (e >= 4 && e >= s) return 'eng';
    return 'any';
  }

  function guessTitle(text) {
    const m = text.match(/\b((?:(?:Senior|Sr\.?|Lead|Staff|Principal|Junior|Associate|Enterprise|Founding|Technical|Customer|Product|Software|Backend|Frontend|Front-End|Full[- ]Stack|Data|Account|Sales|Marketing|Payments|Platform|Engineering|Brand|Graphic|Visual|UX|UI|Content|Growth|Support|Success|Operations|People|Finance|Security|Mobile|DevOps|QA|Solutions|Cloud|Head of|Director of|VP of)\s+){0,4}(?:Engineer|Developer|Designer|Analyst|Recruiter|Scientist|Specialist|Executive|Representative|Architect|Consultant|Coordinator|Manager|Director|Lead|Producer|Writer|Marketer|Strategist|Counsel|Accountant|Controller|Officer|Associate|Head))\b/i);
    if (m) return m[1].replace(/\s+/g, ' ').trim().replace(/\b\w/g, (c) => c.toUpperCase());
    const ask = text.match(/\b(?:get me|find me|need|hiring|looking for)\s+(?:an?\s+)?([a-z0-9&\/ -]{3,40}?)\s+(?:guy|gal|person|hire|candidate|specialist)\b/i);
    return ask ? cap1(ask[1].trim().toLowerCase()) + ' role' : 'Open Role';
  }

  // When the brief names no job title, pick the closest standard designation from what the role does.
  const AREAS = [
    [/\b(?:growth|performance marketing|marketing|seo|brand|content|social media|paid (?:social|media)|d2c)\b/gi, 'Marketing Manager', 'Marketing'],
    [/\b(?:engineer\w*|developer|backend|back-end|frontend|software|devops|api|microservices?)\b/gi, 'Software Engineer', 'Engineering'],
    [/\b(?:sales|business development|account executive|quota|closing|prospect\w*)\b/gi, 'Sales Executive', 'Sales'],
    [/\b(?:design\w*|ux|ui|figma|typography|portfolio)\b/gi, 'Product Designer', 'Design'],
    [/\b(?:customer support|customer success|helpdesk|zendesk|support)\b/gi, 'Customer Support Specialist', 'Support'],
    [/\b(?:data|analytics|sql|dashboards?)\b/gi, 'Data Analyst', 'Data'],
    [/\b(?:recruit\w*|talent|human resources|people ops)\b/gi, 'Talent Acquisition Specialist', 'Talent'],
    [/\b(?:finance|accountant|accounting|audit|fp&a|bookkeep\w*)\b/gi, 'Finance Associate', 'Finance'],
    [/\b(?:product manager|product management|roadmap|prd)\b/gi, 'Product Manager', 'Product'],
    [/\b(?:operations|supply chain|logistics|procurement)\b/gi, 'Operations Manager', 'Operations']
  ];

  function inferTitle(text, pb) {
    const g = guessTitle(text);
    const poor = g === 'Open Role' || / role$/.test(g);
    const generic = /^(?:Lead|Manager|Head|Associate|Specialist|Executive|Director|Officer|Consultant|Coordinator)$/.test(g);
    if (!poor && !generic) return g;
    if (pb && pb.title) return pb.title;
    let best = null;
    let bestN = 0;
    AREAS.forEach((a) => {
      const n = (text.match(a[0]) || []).length;
      if (n > bestN) { best = a; bestN = n; }
    });
    if (generic && best) return best[2] + ' ' + g;
    return best ? best[1] : 'Specialist';
  }

  function phraseAfter(rest) {
    let ph = rest.replace(/^\s*(?:of|in|as|with|building|working|doing|running|using)\s+(?:an?\s+)?/i, '').replace(/^\s*an?\s+/i, '');
    ph = ph.split(/[,(:—–]|\s+(?:in|with|where|including|at|who|that|and)\b/i)[0].trim();
    return ph.split(/\s+/).slice(0, 5).join(' ');
  }

  function findTenure(seg) {
    // "3 to 5 years", "3-5 yrs": a range the hiring manager gave
    const rg = seg.match(/(\d{1,2})\s*(?:to|-|–|—)\s*(\d{1,2})\s*\+?\s*(?:years?|yrs?)\b/i);
    if (rg && +rg[1] < +rg[2]) {
      return { N: +rg[1], max: +rg[2], phrase: phraseAfter(seg.slice(rg.index + rg[0].length)) || 'relevant' };
    }
    const re = /(\d{1,2})\s*(\+|plus)?\s*(?:years?|yrs?)\b/gi;
    let m;
    while ((m = re.exec(seg))) {
      const before = seg.slice(Math.max(0, m.index - 16), m.index).toLowerCase();
      if (/(?:last|past|previous|next|within|every|per)\s*$/.test(before)) continue;
      const hasMin = m[2] || /(?:at least|minimum(?: of)?|min\.?|over|more than)\s*$/.test(before);
      if (!hasMin) continue;
      return { N: +m[1], phrase: phraseAfter(seg.slice(m.index + m[0].length)) || 'relevant work' };
    }
    return null;
  }

  function findLangs(seg) {
    if (!/strong|proficien|fluent|solid|experience|expert|skilled|languages?|fluency/i.test(seg)) return [];
    return LANG_RES.filter((l) => l[1].test(seg)).slice(0, 3);
  }

  function genericFrom(seg) {
    const words = seg
      .replace(MUST_HDR, '').replace(NICE_HDR, '')
      .replace(/^(?:we|they|you|the candidate|candidates?|this person|someone|somebody)\s+/i, '')
      .split(/\s+/)
      .filter(Boolean);
    const lead = new Set(['must', 'should', 'need', 'needs', 'has', 'have', 'to', 'be', 'able', 'also', 'really', 'will', 'a', 'an', 'the', 'some', 'ideally', 'bonus']);
    while (words.length && lead.has(words[0].toLowerCase())) words.shift();
    const cut = words.findIndex((w) => /^(?:is|are|required|preferred|because|so|since|but|as|and|or|who|that)$/i.test(w));
    const head = (cut > 0 ? words.slice(0, cut) : words).slice(0, 5).join(' ').replace(/[,.:;]+$/, '');
    const name = cap1(head) || 'Other requirement';
    const toks = Array.from(new Set((seg.toLowerCase().match(/[a-z][a-z0-9+#.-]{3,}/g) || []).filter((w) => !STOP.has(w)))).slice(0, 6);
    return { name, kw: toks.map((t) => '\\b' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), desc: clip(cap1(seg.trim()), 140) };
  }

  const fromTheme = (t) => ({ theme: t, name: t.name, desc: t.desc, keywords: t.kw, kind: t.kind, rubric: t.rubric ? toRubric(t.rubric) : rubricForWhat(t.what || t.name.toLowerCase()) });

  /* ---------- generate ---------- */
  function generate(brief) {
    const text = String(brief || '').trim();
    const domain = detectDomain(text);
    const items = new Map(); // key -> item (insertion order = order of appearance)
    let lastTier = null;
    let listMode = null; // set by a bare "Must haves:" / "Nice to have:" line; the lines after it are list items
    let generics = 0;
    let pedigree = false;

    const add = (key, tier, emph, build) => {
      const cur = items.get(key);
      if (cur) {
        cur.mentions++;
        cur.emph = cur.emph || emph;
        if (cur.tier === 'nice' && tier === 'must') cur.tier = 'must';
      } else {
        items.set(key, Object.assign({ key, tier, emph, mentions: 1, origin: 'brief' }, build()));
      }
    };

    for (const piece of segmentsOf(text)) {
      const raw = piece.text;
      const bullet = /^\s*(?:[-*>]|\d+[.)])\s+/.test(raw);
      let seg = raw.replace(/^\s*(?:[-*>]|\d+[.)])\s+/, '');
      if (EXCLUDE.test(seg) || SKIP.test(seg)) continue;
      if (PED_FLAG.test(seg)) {
        pedigree = true;
        const stripped = seg.replace(PEDIGREE, '').trim();
        seg = stripped === seg.trim() && seg.length < 60 ? '' : stripped; // a short pure-pedigree line is not also a generic criterion
        if (seg.length < 4) continue;
      }
      let tier = null;
      let explicit = false;
      if (MUST_HDR.test(seg)) { tier = 'must'; explicit = true; seg = seg.replace(/^[^:]*:/, '').trim(); listMode = null; }
      else if (NICE_HDR.test(seg)) { tier = 'nice'; explicit = true; seg = seg.replace(/^[^:]*:/, '').trim(); listMode = null; }
      else if (NICE_CUES.test(seg)) { tier = 'nice'; explicit = true; }
      else if (MUST_CUES.test(seg)) { tier = 'must'; explicit = true; }
      else if (listMode && (bullet || seg.length < 100)) { tier = listMode; explicit = true; }
      else if (piece.cont && lastTier) { tier = lastTier; explicit = true; }
      if (explicit) lastTier = tier;
      if (!seg) { listMode = tier; continue; } // a bare "Must haves:" header line
      if (seg.length > 140) listMode = null;

      const themes = THEMES.filter((t) => (t.d === 'any' || t.d === domain) && t.re.test(seg));
      const tenure = findTenure(seg);
      const langs = domain === 'eng' ? findLangs(seg) : [];
      const hasSignal = themes.length || tenure || langs.length;

      if (!explicit) {
        if (REQ_CUES.test(seg)) tier = lastTier || 'must';
        else if (lastTier && hasSignal) tier = lastTier;
        else if (hasSignal && ASK.test(seg)) tier = 'must'; // "get me a growth guy from D2C who ..."
        else continue;
      }
      const emph = EMPH.test(seg);

      if (tenure) {
        add('tenure', tier, emph, () => ({
          kind: 'years',
          N: tenure.N,
          max: tenure.max,
          name: `${cap1(tenure.phrase)}${/experience|background|expertise/i.test(tenure.phrase) ? '' : ' experience'} (${tenure.N}${tenure.max ? '-' + tenure.max : '+'} yrs)`,
          desc: `${tenure.max ? tenure.N + ' to ' + tenure.max : 'At least ' + tenure.N} years of directly relevant ${tenure.phrase === 'relevant' ? '' : tenure.phrase + ' '}experience.`,
          keywords: []
        }));
      }
      if (langs.length) {
        const L = langs.map((l) => l[0]);
        add('langs', tier, emph, () => ({
          kind: 'langs',
          name: `Strong ${L.join(' / ')} skills`,
          desc: `Writes production backend code in ${L.join(' or ')}.`,
          keywords: langs.map((l) => l[2]),
          rubric: toRubric([
            `No ${L.join(' / ')} on the resume`,
            `Some ${L.join(' / ')} exposure, but not a primary language`,
            `Production ${L.join(' / ')} in at least one role`,
            `${L.join(' / ')} as a primary language across roles`,
            `Deep ${L.join(' / ')} expertise: owned services, performance work or language-level leadership`
          ])
        }));
      }
      themes.forEach((t) => add(t.id, tier, emph, () => fromTheme(t)));

      if (!hasSignal && seg.length >= 6) {
        // No known theme: turn each short comma- or "and"-separated part into its own criterion.
        const parts = seg.split(/,\s*(?:and\s+|or\s+)?|\s+and\s+/).map((s) => s.trim()).filter(Boolean);
        const pieces = parts.length > 1 && parts.every((p) => p.split(/\s+/).length <= 8) ? parts : [seg];
        pieces.forEach((p) => {
          const gen = genericFrom(p);
          const key = 'g:' + gen.name.toLowerCase();
          if (!items.has(key)) { if (generics >= 6) return; generics++; }
          add(key, tier, emph, () => ({ name: gen.name, desc: gen.desc, keywords: gen.kw, rubric: rubricForName(gen.name) }));
        });
      }
    }

    // A matched theme can suppress a more generic duplicate (e.g. sales playbook vs mentoring).
    items.forEach((it) => (it.theme && it.theme.suppresses ? it.theme.suppresses : []).forEach((k) => items.delete(k)));

    if (pedigree) {
      const pt = THEMES.find((t) => t.id === 'pedigree');
      if (!items.has('pedigree')) items.set('pedigree', Object.assign({ key: 'pedigree', tier: 'nice', emph: false, mentions: 1, origin: 'brief' }, fromTheme(pt)));
    }
    // Elevate: add the must-haves a strong JD for this kind of role needs, even if the hiring manager did not say them.
    const pb = PLAYBOOKS.find((p) => p.test(text, domain));
    if (pb) {
      pb.must.forEach((id) => {
        const it = items.get(id);
        if (!it) items.set(id, Object.assign({ key: id, tier: 'must', emph: false, mentions: 1, origin: 'jd' }, fromTheme(THEMES.find((t) => t.id === id))));
        else it.tier = 'must';
      });
      Object.keys(pb.retier).forEach((id) => { if (items.has(id)) items.get(id).tier = pb.retier[id]; });
    }
    const rank = (i) => { const r = pb ? pb.order.indexOf(i.key) : -1; return r < 0 ? 99 : r; };
    const all = Array.from(items.values());
    const must = all.filter((i) => i.tier === 'must').sort((x, y) => rank(x) - rank(y)).slice(0, 6);
    const nice = all.filter((i) => i.tier === 'nice').slice(0, 4);
    if (!must.length && !nice.length) {
      throw Object.assign(
        new Error('The Demo engine could not find requirements in this brief. Add lines such as "Must have 5+ years of …" and "Nice to have: …", or switch to Claude.'),
        { code: 'engine_empty' }
      );
    }

    const groupTotal = must.length && nice.length ? { must: 72, nice: 28 } : must.length ? { must: 100, nice: 0 } : { must: 0, nice: 100 };
    const bias = (i) => (pb && pb.weights[i.key]) || 1;
    const weigh = (list, total) => U.allocate(list.map((i) => bias(i) * (1 + 0.25 * (i.mentions - 1)) * (i.emph ? 1.5 : 1)), total);
    const wMust = weigh(must, groupTotal.must);
    const wNice = weigh(nice, groupTotal.nice);
    const criteria = [];
    const push = (list, ws) => list.forEach((it, i) => criteria.push({
      id: 'c' + (criteria.length + 1),
      name: it.name,
      description: it.desc,
      tier: it.tier,
      weight: ws[i],
      rubric: it.kind === 'years' ? yearsRubric(it.N) : it.rubric,
      keywords: it.keywords || [],
      kind: it.kind,
      required: it.N,
      top: it.theme && it.theme.top,
      origin: it.origin
    }));
    push(must, wMust);
    push(nice, wNice);

    const title = inferTitle(text, pb);
    const hasLoc = /remote|hybrid|on-?site|onsite|office|based in|relocat|time zone/i.test(text);
    const hasComp = /salary|compensation|\bcomp\b|\bote\b|base pay|pay range|budget/i.test(text);
    const qs = [];
    if (pedigree) qs.push('Which colleges count as top-tier? The Demo engine looks for IIT, IIM, BITS, ISB, XLRI, SRCC, NIT and global top schools; edit the rubric to match yours.');
    const range = Array.from(items.values()).find((i) => i.max);
    if (range) qs.push(`Is ${range.max} years a hard ceiling, or is more experience fine?`);
    if (must.length >= 4) qs.push('If a strong candidate falls short on one must-have, which one is the real deal-breaker?');
    if (!hasComp) qs.push('What is the compensation range for this level?');
    if (!hasLoc) qs.push('Is the role remote, hybrid or onsite, and in which locations?');
    if (!criteria.some((c) => c.kind === 'years')) qs.push('What is the real minimum years of experience?');

    return {
      roleTitle: title,
      summary: `Screening scorecard for ${title}: ${must.length} must-haves carry ${groupTotal.must}% of the score and ${nice.length} nice-to-haves carry ${groupTotal.nice}%.`,
      openQuestions: qs.slice(0, 3),
      jd: pb ? pb.jd : null,
      sampleSet: pb && pb.sampleFit(text) ? pb.sampleSet : null,
      criteria,
      engine: 'demo'
    };
  }

  function rubricForWhat(what) { return toRubric(rubricFrom(what)); }
  function yearsRubric(N) {
    return toRubric([
      `Under ${Math.max(1, N - 2)} years, or none visible`,
      `${Math.max(1, N - 2)}-${N - 1} years, or only partly relevant experience`,
      `About ${N} years: meets the minimum`,
      `${N + 1}-${N + 2} years, clearly relevant`,
      `${N + 3}+ years of directly relevant experience with growing scope`
    ]);
  }

  /* ---------- evaluate ---------- */
  const linesOf = (text) => text.split(/\n+/).map((l) => l.replace(/^[\s•\-*·▪]+/, '').trim()).filter(Boolean);
  const regexes = (c) => (c.keywords || []).map((k) => (k.charAt(0) === '=' ? new RegExp(k.slice(1)) : new RegExp(k, 'i')));

  function yearsOnResume(text) {
    const explicit = Array.from(text.matchAll(/(\d{1,2})\+?\s*(?:years?|yrs?)\b/gi)).map((m) => +m[1]).filter((n) => n <= 45);
    if (explicit.length) return { y: Math.max.apply(null, explicit), basis: 'stated' };
    const now = new Date().getFullYear();
    const spans = Array.from(text.matchAll(/\b((?:19|20)\d{2})\s*[-–—]\s*((?:19|20)\d{2}|present|current|now)\b/gi));
    if (!spans.length) return { y: 0, basis: 'none' };
    const starts = spans.map((m) => +m[1]);
    const ends = spans.map((m) => (/^\d/.test(m[2]) ? +m[2] : now));
    return { y: Math.max.apply(null, ends) - Math.min.apply(null, starts), basis: 'dates' };
  }

  function scoreYears(c, text, ls) {
    const N = c.required || 5;
    const { y, basis } = yearsOnResume(text);
    const score = y >= N + 3 ? 5 : y >= N + 1 ? 4 : y >= N ? 3 : y >= N - 2 ? 2 : 1;
    const line = ls.find((l) => /\d{1,2}\+?\s*(?:years?|yrs?)\b/i.test(l));
    return { score, evidence: y ? (basis === 'stated' && line ? line : `About ${y} years of experience from the dates listed.`) : null };
  }

  function scoreQuota(ls) {
    const q = ls.filter((l) => /quota|attainment/i.test(l));
    if (!q.length) return { score: 1, evidence: null };
    const pcts = [];
    let best = q[0];
    let bestN = -1;
    q.forEach((l) => {
      const ps = Array.from(l.matchAll(/(\d{2,3})\s?%/g)).map((m) => +m[1]);
      pcts.push.apply(pcts, ps);
      if (ps.length > bestN) { best = l; bestN = ps.length; }
    });
    if (!pcts.length) return { score: 2, evidence: best };
    const hit = pcts.filter((p) => p >= 100).length;
    const share = hit / pcts.length;
    const score = hit >= 3 && share >= 0.75 ? 5 : hit >= 2 && share >= 0.5 ? 4 : hit >= 1 ? 3 : 2;
    return { score, evidence: best };
  }

  function scoreLangs(c, ls, text) {
    const freq = regexes(c).reduce((n, r) => {
      const g2 = new RegExp(r.source, r.flags.indexOf('g') < 0 ? r.flags + 'g' : r.flags);
      return n + (text.match(g2) || []).length;
    }, 0);
    const score = freq >= 5 ? 5 : freq >= 3 ? 4 : freq === 2 ? 3 : freq === 1 ? 2 : 1;
    const res = regexes(c);
    const line = ls.find((l) => res.some((r) => r.test(l)));
    return { score, evidence: line || null };
  }

  // Score = distinct keywords found, +1 if the evidence repeats on a second line, +1 if the best line has a number.
  // One keyword alone tops out at 4, and a criterion with a `top` pattern cannot reach 5 without it.
  function scoreKeywords(c, ls, text) {
    const res = regexes(c);
    if (!res.length) return { score: 1, evidence: null };
    const hits = res.filter((r) => r.test(text)).length;
    if (!hits) return { score: 1, evidence: null };
    let best = null;
    let bestN = 0;
    let lineHits = 0;
    ls.forEach((l) => {
      const n = res.filter((r) => r.test(l)).length;
      if (n > 0) lineHits++;
      if (n > bestN || (n === bestN && n > 0 && /\d/.test(l) && !/\d/.test(best || ''))) { best = l; bestN = n; }
    });
    let s = hits === 1 ? 2 : hits === 2 ? 3 : hits === 3 ? 4 : 5;
    if (lineHits >= 2) s++;
    if (best && /\d|%|\$/.test(best)) s++;
    if (hits === 1) s = Math.min(s, 4);
    s = Math.min(5, s);
    if (c.top && !new RegExp(c.top, 'i').test(text)) s = Math.min(s, 4);
    return { score: s, evidence: best };
  }

  // Largest deal size quoted on a deal, ACV, ARR or contract line.
  function scoreDealSize(c, ls, text) {
    let best = null;
    let max = 0;
    ls.forEach((l) => {
      if (!/acv|arr\b|deal|closed|contract|booking|won\b/i.test(l)) return;
      Array.from(l.matchAll(/\$\s?(\d+(?:\.\d+)?)\s?(k|m)\b/gi)).forEach((m) => {
        const v = parseFloat(m[1]) * (m[2].toLowerCase() === 'm' ? 1e6 : 1e3);
        if (v > max) { max = v; best = l; }
      });
    });
    if (!max) {
      const r = scoreKeywords(c, ls, text);
      return { score: Math.min(r.score, 2), evidence: r.evidence };
    }
    const score = max >= 250e3 ? 5 : max >= 150e3 ? 4 : max >= 100e3 ? 3 : max >= 25e3 ? 2 : 1;
    return { score, evidence: best };
  }

  const TOP_ABBR = /\b(?:IIT|IIM|BITS|ISB|XLRI|SRCC|NIT|IIIT|FMS|MDI|NMIMS|MIT|LSE|NUS)\b/;
  const TOP_NAMES = /\b(?:ivy league|harvard|stanford|wharton|insead|oxford|cambridge|london school of economics|princeton|yale|columbia university|cornell|carnegie mellon|uc berkeley|indian institute of (?:technology|management)|birla institute of technology|indian school of business|shri ram college of commerce|delhi school of economics|st\.? stephen)/i;
  const EDU_LINE = /\b(?:university|college|institute|school of|b\.?tech|m\.?tech|mba|pgdm|b\.?com|m\.?com|bba|b\.?sc|m\.?sc|bachelor|master|degree|diploma)\b|\b(?:IIT|IIM|BITS|ISB|XLRI|SRCC|NIT)\b/i;
  function scorePedigree(ls) {
    const edu = ls.filter((l) => EDU_LINE.test(l));
    const found = new Set();
    let first = '';
    edu.forEach((l) => {
      const hits = (l.match(new RegExp(TOP_ABBR.source, 'g')) || []).concat((l.match(new RegExp(TOP_NAMES.source, 'gi')) || []).map((x) => x.toLowerCase()));
      hits.forEach((h) => found.add(h.toLowerCase()));
      if (hits.length && !first) first = l;
    });
    if (found.size >= 2) return { score: 5, evidence: first };
    if (found.size === 1) return { score: 4, evidence: first };
    if (edu.length) return { score: 2, evidence: edu[0] };
    return { score: 1, evidence: '' };
  }

  function guessName(text, i) {
    const first = (text.split(/\n/).find((l) => l.trim()) || '').trim();
    return /^[A-Za-z][A-Za-z'’.-]+(?:\s+[A-Za-z][A-Za-z'’.-]+){1,3}$/.test(first) && first.length <= 40 ? first : 'Candidate ' + U.letter(i);
  }

  function evaluate(scorecard, candidates) {
    return candidates.map((cand, i) => {
      const text = String(cand.text || '');
      const ls = linesOf(text);
      const scores = {};
      scorecard.criteria.forEach((c) => {
        const r = c.kind === 'years' ? scoreYears(c, text, ls)
          : c.kind === 'quota' ? scoreQuota(ls)
          : c.kind === 'langs' ? scoreLangs(c, ls, text)
          : c.kind === 'dealsize' ? scoreDealSize(c, ls, text)
          : c.kind === 'pedigree' ? scorePedigree(ls)
          : scoreKeywords(c, ls, text);
        scores[c.id] = { score: r.score, evidence: r.evidence ? clip(r.evidence, 150) : 'No evidence in resume.' };
      });
      const items = scorecard.criteria.map((c) => ({ c, s: scores[c.id].score }));
      const strengths = items.filter((x) => x.s >= 4).sort((a, b) => b.c.weight * b.s - a.c.weight * a.s).slice(0, 3).map((x) => `${x.c.name} (${x.s}/5)`);
      const gaps = items.filter((x) => x.s <= 2)
        .sort((a, b) => (b.c.tier === 'must') - (a.c.tier === 'must') || b.c.weight - a.c.weight)
        .slice(0, 3)
        .map((x) => `${x.c.name}: ${x.s <= 1 ? 'no evidence' : 'limited evidence'}${x.c.tier === 'must' ? ' (must-have)' : ''}`);
      return {
        name: (cand.name || '').trim() || guessName(text, i),
        scores,
        strengths,
        gaps,
        rationale: strengths.length
          ? `Keyword matching found its strongest evidence for ${strengths[0].replace(/ \(\d\/5\)$/, '')}${gaps.length ? `; weakest on ${gaps[0].split(':')[0]}` : ''}.`
          : 'Keyword matching found little direct evidence against this scorecard.'
      };
    });
  }

  g.DemoEngine = { generate, evaluate, rubricForName, inferTitle };
})(window);
