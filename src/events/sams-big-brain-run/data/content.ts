import cactusLogo from "../../../assets/campaigns/bigBrainRun/sponsors/cactus-logo-horz.avif";
import drymaxLogo from "../../../assets/campaigns/bigBrainRun/sponsors/drymax_logo_hi-res-scaled.webp";
import garminLogo from "../../../assets/campaigns/bigBrainRun/sponsors/garmin-logo-black.webp";
import icebreakerLogo from "../../../assets/campaigns/bigBrainRun/sponsors/icebreaker-MTN-Logo-Black (1).avif";
import mizunoLogo from "../../../assets/campaigns/bigBrainRun/sponsors/mizuno-logo.webp";
import shoeClinicLogo from "../../../assets/campaigns/bigBrainRun/sponsors/shoe-clinic-logo.webp";
import vwLogo from "../../../assets/campaigns/bigBrainRun/sponsors/vw-logo.png";
import neversecondLogo from "../../../assets/campaigns/bigBrainRun/sponsors/nvr2nd-logo.webp";
import southlandLogo from "../../../assets/campaigns/bigBrainRun/sponsors/southland-logo.webp";
import btsLogo from "../../../assets/campaigns/bigBrainRun/sponsors/brain-tumour-support-logo.png";
import raiselyIcon from "../../../assets/campaigns/bigBrainRun/sponsors/raisely-icon.webp";
import nanosLogo from "../../../assets/campaigns/bigBrainRun/sponsors/nanos-logo.webp";
import pwiLogo from "../../../assets/campaigns/bigBrainRun/sponsors/people-with-ideas-logo.webp";
import badgeLogo from "../../../assets/campaigns/bigBrainRun/sams-bigbrainrun27-badge-ochre.webp";
import { SPLIT_DONATIONS_ON } from "../config";

/* ─────────────────────────────────────────
   Core facts and lines used across pages
───────────────────────────────────────── */

export const BBR_TAGLINE = "It's a no-brainer.";

export const BBR_FACTS = {
  days: 25,
  ultras: 25,
  /**
   * Headline distance. V3 mapbook route (Dec 2026): 1,158.9 km. Proposed route shown on the site: 1,188 km.
   */
  distanceKm: 1151,
  start: "Cape Reinga",
  finish: "Wellington",
  when: "January 2027",
  startDate: "16 January 2027",
} as const;

/** The fourth figure in the stats bars: who is behind Sam. */
export const BBR_BEHIND_HIM = { value: "1", label: "global whānau behind him" } as const;

/* ─────────────────────────────────────────
   Where the money goes. Wording depends on SPLIT_DONATIONS_ON (config.ts): with it on, donors
   can give to NANOS, to the campaign, or both, so nothing may say "100% goes to NANOS".
───────────────────────────────────────── */

const SPLIT = SPLIT_DONATIONS_ON;

export const BBR_MONEY = SPLIT
  ? {
      /** Short line: footer, under donate buttons. */
      line: "Give to NANOS, the campaign, or both",
      heroSub: "A reason for all of us to come together.",
      finalAsk:
        "Your donation can go to NANOS to help get the registry moving, to the campaign that makes the run happen, or both.",
      /** Above the Raisely form. */
      formNote: "Choose NANOS, the campaign or both on the form",
      raisedLabel: "raised so far",
      metaSentence: "Give to NANOS, the campaign, or both.",
    }
  : {
      line: "Donations go to NANOS",
      heroSub: "Your donation goes to NANOS for brain cancer research.",
      finalAsk: "Every donation goes to NANOS to help get the registry moving.",
      formNote: "Donations go to NANOS, less payment fees",
      raisedLabel: "raised for NANOS so far",
      metaSentence: "Donations go to NANOS.",
    };

/** Under the donate form's money line. Raisely emails a receipt automatically (from Brain Tumour Support NZ). */
export const BBR_TAX_NOTE = "Receipt emailed for your tax credit";

/** Kept for existing imports: the short money line. */
export const BBR_MONEY_LINE = BBR_MONEY.line;

/** The second route, shown when SPLIT_DONATIONS_ON: money for the run itself. */
export const BBR_CAMPAIGN_FUND = {
  label: "Help fund the campaign",
  name: "Sam's Big Brain Run campaign",
  role: "Puts brain cancer in front of the whole country: 25 ultramarathons, a documentary, and the publicity and crew that make it possible.",
  logoSrc: badgeLogo,
} as const;

/** Who owns the site, for the footer's legal line. Add the NZBN when it's confirmed. */
export const BBR_SITE_OWNER = { name: "Big Brain Foundation Ltd", nzbn: "" } as const;

export type PartnerId = "bts" | "nanos";

/**
 * NANOS, who receive the donations at the end of the run, and our charity partner, who hold them until then in a
 * separate account for Sam's run and issue the receipts. Shown in a pop-up rather than linking away,
 * so visitors stay on Sam's page; each pop-up links to the partner's own site.
 */
export const BBR_PARTNERS: Record<
  PartnerId,
  { name: string; shortName: string; logoSrc: string; href: string; hrefLabel: string; about: string[]; role: string }
> = {
  nanos: {
    name: "New Zealand Aotearoa Neuro-Oncology Society",
    shortName: "NANOS",
    logoSrc: nanosLogo,
    href: "https://www.nanos.co.nz",
    hrefLabel: "nanos.co.nz",
    about: [
      "NANOS is a national society that brings together brain tumour clinicians, researchers, patients and patient support groups. It was launched in 2023 to improve brain tumour care and research in Aotearoa.",
      "NANOS is already developing a National Brain Tumour Registry: consistent, connected information about people diagnosed with brain tumours in New Zealand.",
    ],
    role: SPLIT
      ? "Receives the money given to NANOS through Sam's run, less payment fees, for the National Brain Tumour Registry."
      : "Receives the donations made through Sam's run, less payment fees, for the National Brain Tumour Registry.",
  },
  bts: {
    name: "Brain Tumour Support NZ",
    shortName: "Brain Tumour Support NZ",
    logoSrc: btsLogo,
    href: "https://www.braintumoursupport.org.nz",
    hrefLabel: "braintumoursupport.org.nz",
    about: [
      "Brain Tumour Support NZ is a registered New Zealand charity that supports people with brain tumours and their whānau.",
    ],
    role: SPLIT
      ? "Our registered charity partner. Holds donations in a separate account for Sam's run, then transfers the money given to NANOS to NANOS at the end of the run."
      : "Our registered charity partner. Holds donations in a separate account for Sam's run, then transfers them to NANOS at the end of the run.",
  },
};

export type FlowStep = {
  id: string;
  name: string;
  role: string;
  partner?: PartnerId;
  logoSrc?: string;
  /** Shown beside the step, in the same card: "In partnership with ...". */
  inPartnershipWith?: PartnerId;
};

/** Every donation starts here. */
export const BBR_FLOW_START: FlowStep = {
  id: "raisely",
  name: "Raisely",
  role: "Secure online donation",
  logoSrc: raiselyIcon,
  inPartnershipWith: "bts",
};

/**
 * Where a donation goes after Raisely. One route (NANOS) normally; two when SPLIT_DONATIONS_ON.
 * Shown wherever donors might ask "who handles my money?".
 */
export const BBR_DONATION_ROUTES: { id: string; label: string; steps: FlowStep[] }[] = [
  {
    id: "nanos",
    label: "Give to NANOS",
    steps: [
      {
        id: "nanos",
        name: "The New Zealand Aotearoa Neuro-Oncology Society (NANOS)",
        role: "Receives the donations at the end of the run, less payment fees, for the National Brain Tumour Registry.",
        partner: "nanos",
      },
    ],
  },
  ...(SPLIT
    ? [
        {
          id: "campaign",
          label: BBR_CAMPAIGN_FUND.label,
          steps: [
            {
              id: "campaign",
              name: BBR_CAMPAIGN_FUND.name,
              role: BBR_CAMPAIGN_FUND.role,
              logoSrc: BBR_CAMPAIGN_FUND.logoSrc,
            },
          ],
        },
      ]
    : []),
];

/* ─────────────────────────────────────────
   Why Sam runs (approved wording from the live site, restructured per organiser notes)
───────────────────────────────────────── */

export const BBR_WHY_SAM_RUNS = {
  heading: "A personal reason. A shared purpose.",
  paragraphs: [
    "After facing his own mental health struggles, Sam realised life was too short to stand still. He chose to push himself beyond his limits, challenging both his mind and body.",
    "Sam’s cousin Georgie’s brain cancer diagnosis brought the cause close to home. Now he’s turning a personal challenge into an invitation: come together, listen to the people affected, and help support the research we need.",
    "He’s taking on the kilometres. All of us can play a part.",
  ],
} as const;

/** NANOS introduction on the donate page. */
export const BBR_NANOS_INTRO = {
  heading: "Behind every diagnosis is a person, a whānau and an experience that matters.",
  paragraphs: [
    "NANOS is already developing a national brain tumour registry: a dedicated resource to help researchers and clinicians better understand brain tumours in New Zealand.",
    "Donations to NANOS through this campaign support that work, helping build a stronger foundation for future research.",
  ],
} as const;

/** Intro to the registry panel on the donate page. NANOS is already introduced above it (BBR_NANOS_INTRO). */
export const BBR_REGISTRY_INTRO =
  "Currently, New Zealand lacks the basic data to understand brain tumour patients' conditions, treatment and experience. Building a dedicated database to understand New Zealanders diagnosed with brain tumours will unlock enormous potential.";

/** Sam's full story, in his own words (StoryModal). */
export const BBR_STORY = {
  pullQuote: '"This is about far more than running. This is a story about people."',
  paragraphs: [
    "I'm Sam Saunt-Lord, 20 years old from Wellington. In January 2027, I will run 25 consecutive ultra-marathons down New Zealand's North Island to raise awareness and support for brain cancer research.",
    "I'm inspired by my cousin Georgie, who lives in the UK and was diagnosed with glioblastoma, the most aggressive form of brain cancer. I'm running to support NANOS's work to develop a national brain tumour registry here in Aotearoa.",
    "Along the way, I'll be sharing kōrero with patients, whānau, caregivers, clinicians and researchers whose lives have been touched by this disease.",
    "A documentary is being made and filming has started. It will follow the physical challenge of running around 1,160 kilometres in 25 days, and the human stories of resilience, determination, hope and courage in the brain cancer community of Aotearoa.",
    "This run will push me to the edge of my physical and emotional limits: fatigue, injury, weather and the relentless demands of consecutive ultra-marathons.",
    "But this is about far more than running. It is a story about Kiwis coming together, about bravery in the face of adversity, and about finding hope when the odds seem overwhelming.",
  ],
} as const;

/** Georgie's story, in her own words. She lives in the UK. */
export const BBR_GEORGIE = {
  pullQuote:
    '"I will fight for as long as I possibly can but want to ensure that the best is being done for the whole brain cancer community."',
  context:
    "Georgie lives in the UK and is not being treated in New Zealand. Her story is why the family asked what they could do here at home.",
  paragraphs: [
    "I have had multiple migraines every month for over 20 years, but on this occasion, it was different. It got worse quickly. I came in from outside, sat on the sofa and it exploded in my head. My last thought was, that's it, I'm gone.",
    "The date of the seizure was 20th May 2023. That was the start of my journey. A few days later I was informed about the brain tumour.",
    "My procedure has been the standard approach: operate to remove the big chunk, then radio and chemo, followed by more chemo. The standard procedure has not changed in decades, nor has life expectancy - the average is 18 months. What we need is more research, more trials, more exploration; fundamentally we need more investment.",
    "Whilst I have a GBM (Glioblastoma tumour), I also have a life I love, a world I'm incredibly grateful for, a history that inspires and builds my strength, and a family that I am utterly devoted to.",
    "Limited life expectancy brings forward your priorities. The main one is my family - particularly my kids - being around as long as possible. I was 13 when my father died. It was gutting, he was a wonderful man, and everyone loved being with him. You can focus on the loss, but over time I was able to focus on the strength he gave me.",
    "One fear that stewed a little longer than others was 'discovering you were going to die'. I thought that would be the worst thing to live with. And yet, when that fear became a reality, my biggest fear disappeared. Now I knew I was going to die earlier than scheduled, but now I could make plans!",
  ],
  secondQuote: '"Now I knew I was going to die earlier than scheduled, but now I could make plans!"',
} as const;

/* ─────────────────────────────────────────
   Why it matters: sourced, non-critical facts
───────────────────────────────────────── */

export type SourcedStat = {
  value: string;
  label: string;
  source: string;
  href: string;
  /** Roll the number in. Kept off for death statistics on purpose. */
  animate?: boolean;
};

export const BBR_STATS: SourcedStat[] = [
  {
    value: "#1",
    label: "cancer killer of people under 40",
    source: "Brain Tumour Support NZ",
    href: "https://www.braintumoursupport.org.nz/ten-facts",
  },
  {
    value: "64%",
    label: "of childhood cancer deaths in New Zealand were due to brain cancer, between 2010 and 2019",
    source: "Child Cancer Network",
    href: "https://www.childcancernetwork.org.nz",
  },
  {
    value: "2,400+",
    label: "New Zealanders diagnosed with a brain tumour every year",
    animate: true,
    source: "Health Research Council",
    href: "https://hrc.govt.nz/node/46443",
  },
];

export const BBR_REGISTRY_POINTS = [
  {
    title: "Data that reflects New Zealand.",
    body: "Our own people and our own services, including Māori and Pasifika communities.",
  },
  {
    title: "Patients and families at the centre.",
    body: "Over time, lived experience alongside clinical information.",
  },
  {
    title: "A stronger case for research and trials.",
    body: "Better evidence to pursue clinical trials and better care here.",
  },
] as const;

export const BBR_REGISTRY_WHAT_IF = [
  "What if we could understand how symptoms change, not just the diagnosis?",
  "What if we knew what support patients, carers and families actually need?",
  "What if that helped bring more clinical trials to New Zealand?",
  "What if what we learn here helped people around the world?",
] as const;

export const BBR_REGISTRY_CARE = [
  { title: "Privacy first", body: "Public reports protect identities. No individual records are ever made public." },
  {
    title: "Informed consent",
    body: "Clear choices for patients about taking part in research and sharing their experience.",
  },
  { title: "Māori data sovereignty", body: "Respecting the interests and authority Māori have over Māori data." },
] as const;

/* ─────────────────────────────────────────
   FAQ (public). Bracketed answers still need confirming.
───────────────────────────────────────── */

export const BBR_FAQS = [
  SPLIT
    ? {
        q: "Where does my donation go?",
        a: [
          "That's up to you. On the donation form you can choose either of these, or split your donation between them:",
          "NANOS, the New Zealand Aotearoa Neuro-Oncology Society. This supports its work developing a national brain tumour registry.",
          "Sam's Big Brain Run campaign. This helps put brain cancer in front of the whole country, through 25 ultramarathons, a documentary and a nationwide push to get people talking. It funds the filming, publicity, travel and crew that make it possible.",
          "Payments are processed securely by Raisely and Stripe, and held by Brain Tumour Support NZ, our charity partner, in a separate account for Sam's run. At the end of the run, the money given to NANOS is transferred to NANOS. Raisely and Stripe take a fee, about 10% of each donation.",
        ].join("\n\n"),
      }
    : {
        q: "Where does my donation go?",
        a: [
          "Donations made through this site go to NANOS, the New Zealand Aotearoa Neuro-Oncology Society, to support its work developing a national brain tumour registry.",
          "Payments are processed securely by Raisely and Stripe, and held by Brain Tumour Support NZ, our charity partner, in a separate account for Sam's run. At the end of the run, the funds are transferred to NANOS. Raisely and Stripe take a fee, about 10% of each donation.",
        ].join("\n\n"),
      },
  ...(SPLIT
    ? [
        {
          q: "What does funding the campaign pay for?",
          a: "Getting brain cancer seen and talked about across New Zealand. Your support helps film the documentary, share the stories of people living with brain cancer, and bring the campaign to media and communities along the way. It also keeps Sam and his crew on the road from Cape Reinga to Wellington, covering travel, food and accommodation.",
        },
      ]
    : []),
  {
    q: "Does Sam have brain cancer?",
    a: "No. Sam's cousin Georgie, who lives in the UK, has brain cancer. Her experience inspired the family to ask what they could do to help people affected by brain cancer here in New Zealand.",
  },
  {
    q: "Where does Brain Tumour Support NZ fit in?",
    a: "Brain Tumour Support NZ is our charity partner: a registered New Zealand charity that supports people with brain tumours and their whānau. Donations made through this site go into a separate account it holds for Sam's run, and it transfers them to NANOS at the end of the run. It also issues the receipts for donations.",
  },
  {
    q: "Who are NANOS?",
    a: "A national society that brings together brain tumour clinicians, researchers, patients and patient support groups. It was launched in 2023 to improve brain tumour care and research in Aotearoa.",
  },
  {
    q: "What is a brain tumour registry?",
    a: "An organised collection of information that builds a clearer picture of a condition and the people affected by it. NANOS's registry aims to bring together information about brain tumours in New Zealand so it can be used for research and for understanding care.",
  },
  {
    q: "Doesn't New Zealand already collect cancer data?",
    a: "Yes. The registry builds on that foundation with more detailed information specific to brain tumours: tumour type, treatment, progress and, over time, people's experience.",
  },
  {
    q: "Will people's information be protected?",
    a: "Yes. The registry is being designed around privacy, informed consent and Māori data sovereignty. Anything shared publicly would be reports and summaries that protect people's identities, never individual records.",
  },
  {
    q: "Is my donation tax-deductible?",
    a: [
      "Yes. Donations are received by Brain Tumour Support NZ, a registered charity, so you can use your receipt to claim a tax credit from Inland Revenue: a third of what you give, on donations of $5 or more.",
      "Donate online and you'll be emailed a receipt automatically. If you donated another way, such as by eftpos, email hi@braintumoursupport.org.nz and they'll send you one.",
    ].join("\n\n"),
  },
  {
    q: "Can I run with Sam?",
    a: "Sam runs with his support crew only, so we're not able to have members of the public join him on the road. You can still cheer from the roadside as he comes through your town, or back him with a donation.",
  },
] as const;

/* ─────────────────────────────────────────
   Socials and sponsors
───────────────────────────────────────── */

export const BBR_SOCIAL = [
  { platform: "instagram", handle: "@sams_bigbrainrun", href: "https://instagram.com/sams_bigbrainrun" },
  { platform: "facebook", handle: "@samsbigbrainrun", href: "https://www.facebook.com/profile.php?id=61574269924245" },
] as const;

export const BBR_SPONSORS = [
  { name: "Cactus", logoSrc: cactusLogo, link: "https://cactusoutdoor.co.nz" },
  { name: "Drymax", logoSrc: drymaxLogo, link: "https://shoeclinic.co.nz/accessories/drymax-socks" },
  { name: "Garmin", logoSrc: garminLogo, link: "https://garmin.com" },
  { name: "Icebreaker", logoSrc: icebreakerLogo, link: "https://ap.icebreaker.com/en-nz" },
  { name: "Mizuno", logoSrc: mizunoLogo, link: "https://nzl.mizuno.com" },
  { name: "Shoe Clinic", logoSrc: shoeClinicLogo, link: "https://shoeclinic.co.nz" },
  { name: "Volkswagen", logoSrc: vwLogo, link: "https://volkswagen.co.nz" },
  { name: "NeverSecond", logoSrc: neversecondLogo, link: "https://www.never2.co.nz/" },
  { name: "Southland", logoSrc: southlandLogo, link: "https://www.locatorbeacons.co.nz/" },
  { name: "People With Ideas", logoSrc: pwiLogo, link: "https://peoplewithideas.co.nz" },
] as const;

/** Crew placeholders until names and photos are confirmed. Hidden until SHOW_CREW is on (config.ts). */
export const BBR_CREW = [
  { name: "[Name]", role: "Director", bio: "[One line on who they are]" },
  { name: "[Name]", role: "Camera", bio: "[One line]" },
  { name: "[Name]", role: "Support driver", bio: "[One line]" },
  { name: "[Name]", role: "Physio", bio: "[One line]" },
] as const;
