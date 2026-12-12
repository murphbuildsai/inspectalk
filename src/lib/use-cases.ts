/**
 * Use-case landing pages (D-084): one public page per search phrase a buyer types before they know the brand, such
 * as "move-out inspection checklist". The phrase opens each page's title, address, heading and first sentence.
 *
 * Every claim must be true to the code: rooms and items come from the built-in templates (src/domain/templates.ts),
 * statuses and severities from src/domain/labels.ts and schemas.ts, the comparison from D-080, the signature page
 * from D-079 (signed by hand or in the member's own e-signature tool; Inspectalk does not e-sign), and prices and
 * minutes from the pricing page. Phrases were picked by US search volume and who ranks for them (D-085). Pure data: the auth proxy, sitemap and llms.txt read the paths from here.
 */

export type UseCase = {
  /** Path without the leading slash; starts with the search phrase. */
  slug: string;
  /** The search phrase, as people type it. */
  phrase: string;
  /** Short name for links between pages. */
  linkLabel: string;
  /** Page title (the layout adds " | Inspectalk"). Starts with the phrase; keep under about 47 characters. */
  title: string;
  /** Meta description. Starts with the phrase. */
  description: string;
  /** Who it is for, shown above the heading. */
  audience: string;
  /** H1. Starts with the phrase. */
  heading: string;
  /** Opening paragraph. Its first sentence starts with the phrase. */
  intro: string;
  /** Spoken examples: what the inspector says and what Inspectalk records. Illustrative, labelled as examples. */
  examples: { say: string; recorded: string }[];
  /** The built-in template this use case starts from. */
  template: { name: string; note: string; rooms: { name: string; items: string[] }[] };
  /** What the report and PDF hold for this use case. */
  report: { title: string; text: string }[];
  /** The plan that fits, from the pricing page. */
  plan: { name: string; price: number; text: string };
  /** Questions people ask about this use case; mirrored as FAQPage JSON-LD. */
  faq: { q: string; a: string }[];
  /** A free printable file to download (D-086), served from public/. */
  download?: Download;
};

export type Download = {
  /** Path of the file in public/, with the leading slash. */
  href: string;
  /** Button text. */
  label: string;
  /** One line under the checklist: what the file holds. */
  note: string;
};

/**
 * Printable move-in & move-out checklist (D-086). Built from the rooms below by scripts/checklists/make-move-checklist.py;
 * a unit test checks the PDF lists every room and item of the built-in template.
 */
export const MOVE_CHECKLIST_PDF: Download = {
  href: "/downloads/move-in-move-out-inspection-checklist.pdf",
  label: "Download the free checklist (PDF)",
  note:
    "Free printable PDF, no email needed: every room and item above, move-in and move-out columns side by side, condition and photo boxes, room for notes, three blank rooms and a signature page for landlord and tenant.",
};

const UNIT_ROOMS = [
  { name: "Entry & hallway", items: ["Doors & locks", "Walls & paint", "Flooring", "Smoke detector"] },
  { name: "Living room", items: ["Walls & paint", "Flooring", "Windows & blinds", "Outlets & lighting"] },
  { name: "Kitchen", items: ["Cabinets & drawers", "Countertops", "Appliances", "Sink & faucet"] },
  { name: "Bedroom", items: ["Walls & paint", "Flooring", "Closet & doors", "Windows & blinds"] },
  { name: "Bathroom", items: ["Toilet", "Shower / tub", "Vanity & sink", "Ventilation fan"] },
];

const SAFETY_ROOM = {
  name: "Safety & systems",
  items: ["Smoke detectors", "Carbon monoxide detectors", "HVAC filter", "Water heater", "Signs of leaks", "Signs of pests"],
};

const HOME_SYSTEMS = [
  { name: "Exterior & grounds", items: ["Grading & drainage", "Siding & trim", "Walkways & driveway", "Decks & porches", "Exterior doors"] },
  { name: "Roof", items: ["Roof covering", "Flashing", "Gutters & downspouts", "Chimney", "Skylights & penetrations"] },
  { name: "Structure & foundation", items: ["Foundation walls", "Floor structure", "Basement or crawlspace", "Signs of water intrusion"] },
  { name: "Attic & insulation", items: ["Attic access", "Insulation", "Ventilation", "Roof framing"] },
  { name: "Electrical", items: ["Service entrance", "Main panel", "Branch wiring", "Outlets & GFCI", "Smoke & CO detectors"] },
  { name: "Plumbing", items: ["Water supply & pressure", "Drain & waste lines", "Water heater", "Fixtures & leaks"] },
  { name: "Heating & cooling", items: ["Heating system", "Cooling system", "Ductwork & vents", "Thermostat", "Filters"] },
  { name: "Kitchen", items: ["Cabinets & counters", "Sink & faucet", "Appliances", "Outlets & GFCI"] },
  { name: "Bathrooms", items: ["Toilets", "Showers & tubs", "Sinks & vanities", "Ventilation"] },
  { name: "Interior", items: ["Walls & ceilings", "Floors", "Windows", "Interior doors", "Stairs & railings"] },
  { name: "Garage", items: ["Garage door & opener", "Fire separation door", "Floor & walls"] },
];

const PHOTOS = {
  title: "Photos on the finding they prove",
  text: "Attach up to three photos to each finding, up to 20 per inspection. They're stored privately, location data is removed, and they print beside the finding in the PDF.",
};

const RENTAL_SIGNATURES = {
  title: "A signature page for landlord and tenant",
  text: "Page one lists the inspection date, the inspector and the people involved. The last page has landlord or manager and tenant blocks, and a box where the tenant agrees with the report or writes why not. Sign by hand on a printed copy or with your own e-signature tool.",
};

export const USE_CASES: readonly UseCase[] = [
  {
    slug: "move-out-inspection-checklist",
    phrase: "move-out inspection checklist",
    linkLabel: "Move-out inspection checklist",
    title: "Move-out inspection checklist you fill by voice",
    description:
      "Move-out inspection checklist for landlords, room by room. Use it on paper, or say what you see and get a report that compares move-out with move-in.",
    audience: "For landlords and property managers",
    heading: "Move-out inspection checklist, room by room, by voice.",
    intro:
      "A move-out inspection checklist should leave you with a record you can stand behind when the deposit comes up. The full list is below, room by room. With Inspectalk you walk the unit and say what you see; Avery, the AI inspection assistant, files each finding on the right room and checklist item, and the report puts the move-in condition beside today's.",
    examples: [
      { say: "“Kitchen. The countertop has a burn mark by the stove, I'd call that moderate.”", recorded: "Moderate finding on Kitchen › Countertops" },
      { say: "“Bedroom carpet has a stain about the size of a plate. Walls and closet are fine.”", recorded: "Finding on Bedroom › Flooring; Walls & paint and Closet & doors marked Satisfactory" },
      { say: "“Smoke detector in the hallway is missing.”", recorded: "Entry & hallway › Smoke detector set to Needs attention" },
    ],
    template: {
      name: "Move-out inspection",
      note: "The built-in move-out template covers an apartment or rental unit at the end of a tenancy. Use the list on paper if you like, or start it in Inspectalk. Add rooms by voice (“add a second bedroom with the same checklist”) or build your own template once and reuse it.",
      rooms: UNIT_ROOMS,
    },
    report: [
      {
        title: "Move-out compared with move-in",
        text: "Link the move-in inspection you did for the unit. Each item shows its move-in condition beside today's, labelled New since move-in, Noted at move-in, Improved or No change. The move-in is copied when you link it, so editing it later can't change this report.",
      },
      PHOTOS,
      RENTAL_SIGNATURES,
    ],
    plan: { name: "Pro", price: 79, text: "600 voice minutes a month, sized for roughly 8 to 13 apartment move-outs. Landlords with a few units a month usually fit Solo at $19." },
    faq: [
      {
        q: "What should a move-out inspection record?",
        a: "The condition of each room and item at the end of the tenancy, what changed since move-in, photos of any damage, and who was there. In Inspectalk every item gets a status (Satisfactory, Needs attention or Not inspected with a reason), every finding gets a severity from cosmetic to major, and the PDF ends with a signature page.",
      },
      {
        q: "Can I compare the move-out with the move-in inspection?",
        a: "Yes, if you did the move-in in Inspectalk while signed in. Pick it on the Report tab and the report and PDF label each item New since move-in, Noted at move-in, Improved or No change. The comparison isn't available in the guest demo.",
      },
      {
        q: "Does Inspectalk decide what the tenant owes?",
        a: "No. Inspectalk records what you report and puts it in a report you approve. It doesn't judge wear and tear, estimate costs or decide deposit deductions; those stay with you.",
      },
      {
        q: "Can I try a move-out inspection without signing up?",
        a: "Yes. Try the demo opens a four-room apartment move-out at a fictional property, with one 3-minute voice session and no email needed. Signing in with Google starts a 14-day free trial with 60 voice minutes.",
      },
    ],
    download: MOVE_CHECKLIST_PDF,
  },
  {
    slug: "move-in-inspection-checklist",
    phrase: "move-in inspection checklist",
    linkLabel: "Move-in inspection checklist",
    title: "Move-in inspection checklist you fill by voice",
    description:
      "Move-in inspection checklist for landlords: record the unit room by room by voice, with photos and a signature page, then compare it with the move-out.",
    audience: "For landlords and property managers",
    heading: "Move-in inspection checklist that sets up the move-out.",
    intro:
      "A move-in inspection checklist is only as useful as the move-out it protects. The full list is below, room by room, and Inspectalk records the unit's condition room by room while you talk, and keeps that move-in on file so the move-out report can show, item by item, what changed.",
    examples: [
      { say: "“Living room. Two small nail holes above the couch, cosmetic.”", recorded: "Cosmetic finding on Living room › Walls & paint" },
      { say: "“Bathroom fan is noisy but works. Toilet, tub and vanity are good.”", recorded: "Finding on Bathroom › Ventilation fan; three items marked Satisfactory" },
      { say: "“Long scratch on the fridge door, cosmetic.”", recorded: "Cosmetic finding on Kitchen › Appliances, ready for your photo" },
    ],
    template: {
      name: "Move-in inspection",
      note: "The built-in move-in template uses the same rooms and items as the move-out template, on paper or in Inspectalk, so the two line up item by item when you compare them.",
      rooms: UNIT_ROOMS,
    },
    report: [
      {
        title: "A move-in you can compare against",
        text: "When the tenant moves out, link this move-in to the move-out inspection. The move-in is copied at that moment, so the comparison can't shift if anyone edits the move-in later.",
      },
      PHOTOS,
      RENTAL_SIGNATURES,
    ],
    plan: { name: "Solo", price: 19, text: "150 voice minutes a month, for landlords doing a few move-ins and move-outs. Property managers with more units fit Pro at $79." },
    faq: [
      {
        q: "Why do a move-in inspection?",
        a: "It records the unit's condition before the tenant moves in, so damage at move-out can be told apart from what was already there. Inspectalk keeps your move-in inspections so you can link one to the move-out and see each item side by side.",
      },
      {
        q: "Can the tenant sign the move-in report?",
        a: "Yes. The PDF ends with landlord or manager and tenant blocks with printed name, signature and date lines, plus a box for the tenant to agree with the report or write why not. Sign by hand on a printed copy or with your own e-signature tool; Inspectalk doesn't collect e-signatures itself.",
      },
      {
        q: "Can I use my own move-in checklist?",
        a: "Yes. Members can build their own templates with up to 30 rooms and reuse them, or add rooms and checklist items during an inspection by voice or by tapping.",
      },
    ],
    download: MOVE_CHECKLIST_PDF,
  },
  {
    slug: "property-inspection-app",
    phrase: "property inspection app",
    linkLabel: "Property inspection app",
    title: "Property inspection app for rental units",
    description:
      "Property inspection app for rentals: a move-in, move-out and annual rental inspection checklist you fill by voice, then approve as a PDF report.",
    audience: "For landlords and property managers",
    heading: "Property inspection app for every rental walkthrough.",
    intro:
      "A property inspection app for rentals has to handle more than move-out day. Inspectalk has built-in move-in, move-out and annual unit inspections, and the annual one adds the safety and maintenance items landlords check once a year, from smoke and carbon monoxide detectors to the HVAC filter and signs of leaks or pests.",
    examples: [
      { say: "“Safety and systems. Smoke and CO detectors both test fine.”", recorded: "Smoke detectors and Carbon monoxide detectors marked Satisfactory" },
      { say: "“HVAC filter is filthy, that's minor.”", recorded: "Minor finding on Safety & systems › HVAC filter" },
      { say: "“I couldn't get to the water heater, the closet was locked.”", recorded: "Water heater marked Not inspected, reason: closet locked" },
    ],
    template: {
      name: "Annual unit inspection",
      note: "The annual template is the unit's five rooms plus a Safety & systems room. Anything you couldn't reach is marked Not inspected with your reason, and the report lists it under Limitations.",
      rooms: [...UNIT_ROOMS, SAFETY_ROOM],
    },
    report: [
      {
        title: "One report you approve",
        text: "When every item is done, the inspection is ready for review. You read the report, approve it yourself and download the PDF. Avery can't approve anything, and every change is kept in an audit trail.",
      },
      {
        title: "Annual compared with move-in",
        text: "Annual inspections can be compared with the unit's move-in too, so you can see what has changed during the tenancy.",
      },
      RENTAL_SIGNATURES,
    ],
    plan: { name: "Pro", price: 79, text: "600 voice minutes a month for property managers. Landlords with a handful of units usually fit Solo at $19 with 150 minutes." },
    faq: [
      {
        q: "Which rental inspections does Inspectalk cover?",
        a: "Move-in, move-out and annual unit inspections are built in, plus any template you build yourself. All plans include unlimited inspections; voice minutes are the only limit.",
      },
      {
        q: "Does it work without the AI?",
        a: "Yes. Every plan includes manual inspecting: tap each item's status and add findings by hand. Voice with Avery uses your plan's minutes.",
      },
      {
        q: "Do I need special hardware?",
        a: "No. Inspectalk runs in the browser on a phone, tablet or laptop with a microphone. There is nothing to install, and it works best on a phone while you walk the unit.",
      },
    ],
  },
  {
    slug: "home-inspection-app",
    phrase: "home inspection app",
    linkLabel: "Home inspection app",
    title: "Home inspection app you run by voice",
    description:
      "Home inspection app for home inspectors: talk through 11 systems from roof to garage by voice, add photos, and approve a PDF with your license number.",
    audience: "For home inspectors",
    heading: "Home inspection app you run by voice, roof to garage.",
    intro:
      "A home inspection app you talk to lets you keep both hands for the flashlight and the ladder. Inspectalk's full home inspection template is organized by system, and Avery records each finding as you say it, against the right system and item, so the notes are already in order when you get back to the truck.",
    examples: [
      { say: "“Roof. Flashing at the chimney is pulling away, that's major.”", recorded: "Major finding on Roof › Flashing" },
      { say: "“Kitchen. No GFCI on the counter outlets, moderate.”", recorded: "Moderate finding on Kitchen › Outlets & GFCI" },
      { say: "“Attic access is blocked by storage, so not inspected.”", recorded: "Attic access marked Not inspected, reason: blocked by storage" },
    ],
    template: {
      name: "Full home inspection",
      note: "The built-in template covers 11 systems. Use Not inspected for anything you couldn't reach or see; it needs a reason and appears in the report's Limitations list.",
      rooms: HOME_SYSTEMS,
    },
    report: [
      {
        title: "Inspector details on page one",
        text: "The PDF opens with the inspection date, your name and license number, and the client. It ends with an inspector block and a client acknowledgement, signed by hand or with your own e-signature tool.",
      },
      PHOTOS,
      {
        title: "Your words, not the AI's",
        text: "Every finding is recorded as reported by you. Avery can't see the property, never claims she did, and can't approve the report.",
      },
    ],
    plan: { name: "Inspector", price: 179, text: "2,000 voice minutes a month, sized for about 13 full home inspections. Sessions run up to 4 hours." },
    faq: [
      {
        q: "Is Inspectalk a full home inspection software suite?",
        a: "No. It is a voice-first way to record the inspection and produce a reviewed PDF report. It doesn't include scheduling, agreements, payments or a comment library, and it doesn't write narrative for you.",
      },
      {
        q: "How long can a voice session run?",
        a: "On paid plans a session runs until your minutes run out, up to 4 hours. If your phone turns off or loses connection, the session ends within about two minutes and only the time used is counted.",
      },
      {
        q: "Can I change the home inspection checklist?",
        a: "Yes. Add systems or items during the inspection by voice or by tapping, or build your own template once and reuse it on every job.",
      },
    ],
  },
];

export const USE_CASE_PATHS: readonly string[] = USE_CASES.map((u) => `/${u.slug}`);

export function findUseCase(slug: string): UseCase {
  const found = USE_CASES.find((u) => u.slug === slug);
  if (!found) throw new Error(`Unknown use case: ${slug}`);
  return found;
}
