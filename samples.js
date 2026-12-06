/* Realistic, fictional sample briefs and resumes for one-click demos. */
window.SAMPLES = {
  sales: {
    label: 'Enterprise Sales Lead',
    brief: `Hey team, quick brief on the Enterprise Sales Lead role (reports to me, VP Sales). We're a Series C data-observability SaaS, ~$30M ARR, pushing hard into the Fortune 500 this year.

Honestly I need someone who has actually closed big deals, not just run demos. Must have 6+ years in B2B SaaS sales with at least 3 of those in enterprise (deals $150k+ ACV, 6-9 month cycles). They need to have consistently hit quota, I want to see 100%+ attainment at least 3 of the last 4 years.

Has to be comfortable running multi-threaded deals: legal, security review, procurement, a CFO sign-off. Should be able to sell to technical buyers (CTO, VP Eng, data platform leads) without an SE holding their hand. They don't have to be technical but they can't glaze over when someone says Kubernetes or lineage.

Also this person will be our first enterprise lead, so they'll need to build the playbook and mentor 2 junior AEs. Some people-leadership experience is a must, even if it's informal. Based in NYC or remote within US East, travel ~30%.

Nice to have: experience in data / devtools / infra space, MEDDICC or similar, has opened a new vertical or region before. Bonus if they've worked with channel partners (AWS/Snowflake marketplace). Would love someone who's been at a startup between Series B and D.

Please don't send me anyone who's only done SMB/mid-market, or pure account management. Thanks!!`,
    resumes: [
      {
        name: 'Priya Raman',
        text: `Priya Raman
Enterprise Account Executive · New York, NY

Summary
9 years in B2B SaaS sales, the last 5 closing enterprise deals in data observability and infrastructure software. Consistent top performer and first enterprise hire at two scale-ups.

Experience
Senior Enterprise AE, Streamline Data (Series C, data observability) — 2021–Present
• Closed $2.4M in new-logo ARR last year (134% of quota); largest deals were $620K and $1.1M ACV with Fortune 500 banks, 8-month cycles
• Ran multi-threaded deals through legal redlines, security review, procurement and CFO sign-off; built a mutual-action-plan template now used by the whole team
• Sold directly to CTOs, VPs of Engineering and data platform leads; ran Kubernetes and data lineage discovery calls without SE support
• First enterprise hire: wrote the enterprise playbook (MEDDPICC qualification, discovery guide, security FAQ) and mentored 3 junior AEs, 2 now promoted

Enterprise AE, Ledgerline (Series B, developer tools) — 2018–2021
• 118%, 125% and 104% of quota; President's Club 2019 and 2020
• Opened the UK region from scratch: first 6 enterprise customers in 14 months
• Built the AWS Marketplace co-sell motion with channel partners; 22% of new ARR came through partners

Account Executive, Brightpath Software — 2015–2018
• Mid-market SaaS sales, 100%+ of quota in 3 of 3 years

Certifications: MEDDPICC Master Practitioner`
      },
      {
        name: 'Marcus Webb',
        text: `Marcus Webb
Senior Account Executive · Chicago, IL

Summary
7 years in B2B SaaS sales, mostly mid-market with a growing enterprise book. Strong closer who enjoys complex deals.

Experience
Senior AE, CloudMetric (Series B, analytics SaaS) — 2020–Present
• 102% of quota in 2023, 96% in 2022 and 110% in 2021
• Closed 4 enterprise deals between $90K and $140K ACV over 5–7 month cycles; largest was a $140K deal with a regional healthcare network
• Work with legal and procurement on larger deals, partnering with a solutions engineer for security questionnaires and technical deep dives
• Mentored two new reps through onboarding and ran weekly pipeline coaching as an informal team lead

Account Executive, Northgate Systems — 2017–2020
• Mid-market SaaS sales (HR tech), 105% and 98% of quota
• Promoted from SDR to AE in 14 months

Skills: Salesforce, Outreach, Challenger Sale, discovery and demo`
      },
      {
        name: 'Elena Torres',
        text: `Elena Torres
Inside Sales Representative · Austin, TX

Summary
4 years in SaaS inside sales and account management, focused on small business customers and renewals.

Experience
Inside Sales Rep, Tasklane (SMB project-management SaaS) — 2022–Present
• Handle 60+ inbound and outbound SMB accounts; average deal size $9K ACV, 30-day sales cycle
• 88% of annual quota in 2023; 92% in 2024
• Manage renewals and upsells for a portfolio of 120 small business accounts, 91% renewal rate
• Run product demos and 15-minute discovery calls with business owners

Sales Development Rep, Brightline CRM — 2020–2022
• Booked 25 qualified meetings per month; promoted after 14 months

Skills: HubSpot, Salesforce, cold calling, email outreach`
      }
    ]
  },

  backend: {
    label: 'Senior Backend Engineer',
    brief: `Hi all, need a Senior Backend Engineer for the Payments Platform team (reports to the Eng Manager). We're a fintech processing about 40M transactions a month and the core ledger service is going through a rewrite from a Rails monolith to Go services.

Must haves: 5+ years building backend services in production, strong in Go or Java (we're moving to Go, so Go preferred but strong Java is fine if they're willing to ramp). Has to have real experience with distributed systems: queues (Kafka), idempotency, retries, eventual consistency. Needs to be solid on SQL/Postgres, schema design and query tuning, our ledger lives in Postgres. They must have owned a service end to end, including on-call and incident response, not just shipped tickets. Must be able to write a decent design doc and review others' code, since senior here means raising the bar for the team.

Nice to have: payments, fintech or financial ledger experience (PCI, double-entry). Experience with Kubernetes / AWS. Has led a monolith to microservices migration. Mentoring juniors is a plus. Open-source contributions would be cool but not required.

No pure frontend or data science folks please. Remote in US/Canada time zones is fine.`,
    resumes: [
      {
        name: 'Arjun Mehta',
        text: `Arjun Mehta
Staff Backend Engineer · Toronto, Canada (remote)

Summary
8 years building backend services in production, the last 4 on payments and ledger systems. Go and Java, Postgres, Kafka.

Experience
Senior Backend Engineer, PayLoop (fintech, 60M transactions/month) — 2020–Present
• Led the migration of a Rails monolith to Go microservices; moved the core ledger service with zero downtime
• Designed idempotent, retry-safe payment flows on Kafka with eventual consistency guarantees; duplicate postings dropped to zero
• Tuned Postgres schema and queries for a double-entry ledger (partitioning, indexing); p99 query latency fell from 480ms to 60ms
• Owned the ledger service end to end: on-call lead, ran 12 incident reviews and postmortems, defined SLOs and runbooks
• Wrote the design docs and RFCs for the migration, ran weekly architecture review and code review for a 9-engineer team; mentored 3 junior engineers
• Kubernetes on AWS (EKS) with Terraform; implemented PCI DSS controls for card data

Backend Engineer, ShopStack — 2016–2020
• Java (Spring Boot) services and REST APIs for order processing; RabbitMQ queues, PostgreSQL
• Maintainer of an open-source Go Kafka client library (1.2K GitHub stars)`
      },
      {
        name: 'Sofia Lindqvist',
        text: `Sofia Lindqvist
Senior Software Engineer · Stockholm, Sweden (remote)

Summary
6 years of backend development in Java and Spring, mostly e-commerce platforms. Comfortable with Kafka and PostgreSQL, looking to move into payments.

Experience
Senior Software Engineer, Nordic Market (e-commerce) — 2020–Present
• Built and maintained order and inventory microservices in Java 17 and Spring Boot; consume and publish Kafka events
• Optimized slow PostgreSQL queries and added indexes, cutting report generation from 40s to 6s
• Member of the on-call rotation; fixed production incidents and wrote post-incident summaries
• Participate in code review and write short design documents for new features
• Docker and AWS (ECS) deployments through CI/CD pipelines

Software Engineer, Carlsson Digital — 2018–2020
• Java backend for a booking platform; MySQL, REST APIs`
      },
      {
        name: "Kevin O'Brien",
        text: `Kevin O'Brien
Full-Stack Developer · Denver, CO

Summary
3 years of full-stack web development with a focus on React front ends and Node.js APIs for small business apps.

Experience
Full-Stack Developer, BrightSite Studio — 2022–Present
• Build React and TypeScript front ends and Node.js (Express) REST APIs for client websites
• MongoDB data models; deploy to Heroku and Vercel
• Fix bugs and ship features from a shared ticket queue with 4 developers
• Wrote unit tests with Jest

Junior Web Developer, PixelWorks — 2020–2022
• WordPress and PHP sites; basic SQL queries`
      }
    ]
  }
};

/* Resume sets by role, so "Load 3 Sample Resumes" always matches the brief. All people and companies are fictional. */
window.RESUME_SETS = {
  sales: { label: window.SAMPLES.sales.label, resumes: window.SAMPLES.sales.resumes },
  backend: { label: window.SAMPLES.backend.label, resumes: window.SAMPLES.backend.resumes },
  growth: {
    label: 'Growth & Performance Marketing Manager (D2C)',
    resumes: [
      {
        name: 'Aditi Menon',
        text: `Aditi Menon
Growth Marketing Lead · Bengaluru

Summary
5 years in performance marketing for D2C consumer brands. Owns paid acquisition end to end and works from unit economics up.

Experience
Growth Marketing Lead, Glowkind (D2C skincare, Shopify) — 2023–Present
• Own Meta and Google Ads acquisition; scaled monthly ad spend from ₹40L to ₹3.2Cr while cutting CAC 31% and lifting blended ROAS from 1.9 to 3.4
• Built the unit-economics model (LTV by cohort, 60-day payback, contribution margin by channel) the team now scales spend against
• Ran 120+ A/B tests on creatives, offers and landing pages in 18 months; a hypothesis-led creative testing programme lifted conversion rate 24%
• Rebuilt attribution from scratch in GA4 plus a marketing-mix model after finding last-click overstated retargeting; reallocated 18% of budget and improved margin by 6 points
• Partnered with creative and CRM teams on UGC video angles and WhatsApp win-back flows

Performance Marketing Manager, Kiwi Basket (quick-commerce app) — 2021–2023
• Managed Meta, Google and YouTube campaigns for app installs and first orders; reduced CAC 22% while order volume doubled
• Set up incrementality holdouts and a Looker dashboard that leadership reviewed weekly

Education
MBA, IIM Ahmedabad (2021)
B.Tech, IIT Bombay (2019)`
      },
      {
        name: 'Rahul Verma',
        text: `Rahul Verma
Digital Marketing Manager · Gurugram

Summary
3 years in digital marketing for e-commerce brands, running social and search campaigns.

Experience
Digital Marketing Manager, UrbanNest Home Decor (e-commerce) — 2023–Present
• Manage Meta Ads and Google Ads with a monthly ad spend of ₹25L
• Keep ROAS above the target and CAC within the limit set by finance
• Run weekly A/B tests on ad creatives and landing pages
• Traced a sudden drop in orders to its root cause (creative fatigue) and rebuilt the weekly creative refresh cadence
• Report campaign performance in Google Analytics and weekly dashboards for the founders

Marketing Executive, Pixel Edge Digital (agency) — 2022–2023
• Executed social campaigns for 6 consumer brands; handled reporting and client calls

Education
B.Com, Christ University, Bengaluru (2021)`
      },
      {
        name: 'Meera Iyer',
        text: `Meera Iyer
Brand Executive · Pune

Summary
2 years in brand management at a packaged-foods company, focused on TV, print and in-store campaigns.

Experience
Brand Executive, Sunrise Foods — 2023–Present
• Supported TV and print campaigns for two biscuit brands with the media agency
• Coordinated trade promotions with distributors and modern-trade chains
• Managed the brand's social media pages with a content agency; posted weekly and tracked likes and follower growth
• Prepared monthly brand health decks for the marketing head

Education
BBA, Symbiosis College, Pune (2022)`
      }
    ]
  }
};
