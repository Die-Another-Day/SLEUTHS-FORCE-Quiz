// Actions for the FORCE website: public showcase data, the organizer console
// (quiz + question management), the participant exam flow, and the
// anti-cheating integrity system.
//
// Integrity model: correct answers NEVER leave the server during an attempt.
// Each attempt gets its own shuffled question order and shuffled option
// order, generated and stored server-side; scoring maps the participant's
// served choices back to the original options. The exam deadline is derived
// from the server-stored start time, so a changed device clock gains nothing.

import { defineAction, z, type ActionsModule, type SpaceDb } from "@hatch/space-sdk";
import { asc, desc, eq } from "drizzle-orm";
import * as schema from "./schema";

type Db = SpaceDb<typeof schema>;

const quizPublic = z.object({
  id: z.number(),
  title: z.string(),
  description: z.string(),
  category: z.string(),
  status: z.enum(["draft", "live", "closed"]),
  durationMinutes: z.number(),
  perQuestionSeconds: z.number(),
  negativeMarks: z.number(),
  maxViolations: z.number(),
  // Questions on one participant's paper (for the flagship, a fresh draw
  // from the bank); bankCount is the full pool they are drawn from.
  questionCount: z.number(),
  bankCount: z.number(),
  participantCount: z.number(),
  totalPoints: z.number(),
  opensAt: z.string().nullable(),
  closesAt: z.string().nullable(),
  createdAt: z.string(),
});

const quizAdmin = quizPublic.extend({ accessCode: z.string() });

const questionAdmin = z.object({
  id: z.number(),
  quizId: z.number(),
  topic: z.string(),
  prompt: z.string(),
  options: z.array(z.string()),
  correctIndex: z.number(),
  points: z.number(),
  sortOrder: z.number(),
});

const servedQuestion = z.object({
  id: z.number(),
  prompt: z.string(),
  options: z.array(z.string()),
  points: z.number(),
});

const breakdownItem = z.object({
  questionId: z.number(),
  prompt: z.string(),
  options: z.array(z.string()),
  chosenIndex: z.number().nullable(), // index into ORIGINAL options
  correctIndex: z.number(),
  correct: z.boolean(),
  pointsAwarded: z.number(),
});

const attemptView = z.object({
  attemptId: z.number(),
  quizId: z.number(),
  quizTitle: z.string(),
  participantName: z.string(),
  idLabel: z.string(),
  status: z.enum(["active", "submitted", "disqualified"]),
  score: z.number().nullable(),
  totalPoints: z.number(),
  violationCount: z.number(),
  maxViolations: z.number(),
  durationMinutes: z.number(),
  perQuestionSeconds: z.number(),
  startedAt: z.string(),
  endsAt: z.string(),
  serverNow: z.string(),
  submittedAt: z.string().nullable(),
  questions: z.array(servedQuestion),
  answers: z.record(z.string(), z.number()),
  breakdown: z.array(breakdownItem),
});

const quizSettingsInput = {
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(1000).default(""),
  category: z.string().trim().min(1).max(60).default("Forensic Science"),
  durationMinutes: z.number().int().min(1).max(600).default(30),
  perQuestionSeconds: z.number().int().min(0).max(3600).default(0),
  negativeMarks: z.number().int().min(0).max(100).default(0),
  maxViolations: z.number().int().min(1).max(20).default(3),
  shuffleQuestions: z.boolean().default(true),
  shuffleOptions: z.boolean().default(true),
  opensAt: z.string().max(40).nullable().default(null),
  closesAt: z.string().max(40).nullable().default(null),
};

// ---------------- The flagship quiz ----------------
// One core-domain competition: forensic science, crime scene to courtroom.
// The bank holds 120 questions (20 per exhibit); every attempt draws a fresh
// 30-question paper — 5 per exhibit at random — so no two participants get
// the same set. Seeded/extended by the seedFlagshipQuiz action (declared as
// the artifact's post_submit_action); participants enter openly — no access
// code — while every anti-cheating layer still applies.

export const FLAGSHIP_TITLE = "SLEUTH'S";
// The quiz's original name. seedFlagshipQuiz renames a row still carrying it
// in place, so the existing quiz, its questions and its attempts survive the
// retitle; the finders below also match it until the rename has run.
export const LEGACY_FLAGSHIP_TITLE = "The Great Forensic Quiz";
export const FLAGSHIP_DESCRIPTION =
  "SLEUTH'S — FORCE's flagship forensic-science quiz: a fresh thirty-question paper drawn at random from a 120-question bank for every attempt — fingerprints, DNA, toxicology, ballistics, and the investigation of death. One attempt per person, under the full Integrity Shield.";

// One paper = 5 questions drawn from each of the six exhibits.
export const PAPER_PER_TOPIC = 5;
export const PAPER_QUESTIONS = 30;

function isFlagshipTitle(title: string): boolean {
  return title === FLAGSHIP_TITLE || title === LEGACY_FLAGSHIP_TITLE;
}

const FLAGSHIP_QUESTIONS: { topic: string; prompt: string; options: string[]; correctIndex: number }[] = [
  // Crime Scene Investigation
  {
    topic: "Crime Scene Investigation",
    prompt: "Locard's exchange principle, the foundation of trace-evidence science, states that:",
    options: [
      "Every contact leaves a trace",
      "No two people share the same DNA",
      "Blood spatter never lies",
      "The body cools at exactly 1.5°F per hour",
    ],
    correctIndex: 0,
  },
  {
    topic: "Crime Scene Investigation",
    prompt: "A first responder reaches a fresh crime scene. What is the single most important first duty?",
    options: [
      "Photograph the body before anything else",
      "Secure the scene and stop contamination",
      "Collect every visible item into one bag",
      "Question the neighbours immediately",
    ],
    correctIndex: 1,
  },
  {
    topic: "Crime Scene Investigation",
    prompt: "In forensic practice, the 'chain of custody' is:",
    options: [
      "The order in which suspects are arrested",
      "The handcuffs used during transport",
      "The documented record of everyone who handled an exhibit, from seizure to court",
      "The sequence of court hearings in a trial",
    ],
    correctIndex: 2,
  },
  {
    topic: "Crime Scene Investigation",
    prompt: "Officers must search a large open field for a dropped weapon, walking in straight parallel lanes. This is the:",
    options: ["Spiral search", "Wheel search", "Point-to-point search", "Strip (line) search"],
    correctIndex: 3,
  },
  {
    topic: "Crime Scene Investigation",
    prompt: "Wet, bloodstained clothing collected as evidence should be air-dried and then packaged in:",
    options: ["A paper bag", "A sealed plastic packet", "A glass jar of water", "A metal tin"],
    correctIndex: 0,
  },
  // Fingerprints & Impressions
  {
    topic: "Fingerprints & Impressions",
    prompt: "Which fingerprint pattern is found most often in the general population?",
    options: ["Whorl", "Loop", "Tented arch", "Double pocket"],
    correctIndex: 1,
  },
  {
    topic: "Fingerprints & Impressions",
    prompt: "Ninhydrin is the classic chemical used to develop latent fingerprints on:",
    options: ["Glass and metal", "Wet skin", "Paper and cardboard", "Painted walls"],
    correctIndex: 2,
  },
  {
    topic: "Fingerprints & Impressions",
    prompt: "Cyanoacrylate (superglue) fuming develops latent prints mainly on:",
    options: [
      "Raw wood",
      "Human skin",
      "Paper currency only",
      "Non-porous surfaces like plastic and glass",
    ],
    correctIndex: 3,
  },
  {
    topic: "Fingerprints & Impressions",
    prompt: "AFIS, used by police forces to match fingerprints, stands for:",
    options: [
      "Automated Fingerprint Identification System",
      "Advanced Forensic Imaging Service",
      "Automatic File Indexing System",
      "Asian Fingerprint Information Service",
    ],
    correctIndex: 0,
  },
  {
    topic: "Fingerprints & Impressions",
    prompt: "The scientific study of fingerprints for identification is called:",
    options: ["Podiatry", "Dactyloscopy", "Graphology", "Trichology"],
    correctIndex: 1,
  },
  // Forensic Biology & DNA
  {
    topic: "Forensic Biology & DNA",
    prompt: "DNA fingerprinting was introduced in 1984 by:",
    options: ["Francis Crick", "Kary Mullis", "Sir Alec Jeffreys", "Karl Landsteiner"],
    correctIndex: 2,
  },
  {
    topic: "Forensic Biology & DNA",
    prompt: "In a forensic DNA lab, the polymerase chain reaction (PCR) is used to:",
    options: [
      "Photograph DNA under a microscope",
      "Separate blood groups",
      "Date a bloodstain",
      "Make millions of copies of a tiny DNA sample",
    ],
    correctIndex: 3,
  },
  {
    topic: "Forensic Biology & DNA",
    prompt: "CODIS, the DNA database searched across the United States, is maintained by:",
    options: ["The FBI", "Interpol", "The CDC", "The US Supreme Court"],
    correctIndex: 0,
  },
  {
    topic: "Forensic Biology & DNA",
    prompt: "Mitochondrial DNA is inherited:",
    options: [
      "Only from the father",
      "Only from the mother",
      "Equally from both parents",
      "From neither parent",
    ],
    correctIndex: 1,
  },
  {
    topic: "Forensic Biology & DNA",
    prompt: "The Kastle–Meyer test, which turns pink in the presence of blood, is classified as:",
    options: [
      "A confirmatory test for human blood",
      "A DNA test",
      "A presumptive test for blood",
      "A test for semen",
    ],
    correctIndex: 2,
  },
  // Toxicology & Chemistry
  {
    topic: "Toxicology & Chemistry",
    prompt: "Forensic toxicology is principally concerned with:",
    options: [
      "Fingerprint powders",
      "Ballistic trajectories",
      "Handwriting analysis",
      "The detection of drugs and poisons in the body",
    ],
    correctIndex: 3,
  },
  {
    topic: "Toxicology & Chemistry",
    prompt: "At a cleaned-up scene, luminol is sprayed because it:",
    options: [
      "Glows blue where invisible traces of blood remain",
      "Freezes bloodstains for transport",
      "Reveals fingerprints on glass",
      "Neutralises bleach on floors",
    ],
    correctIndex: 0,
  },
  {
    topic: "Toxicology & Chemistry",
    prompt: "Who is regarded as the father of forensic toxicology?",
    options: ["Alphonse Bertillon", "Mathieu Orfila", "Edmond Locard", "Hans Gross"],
    correctIndex: 1,
  },
  {
    topic: "Toxicology & Chemistry",
    prompt: "The classic Marsh test was developed to detect which poison?",
    options: ["Cyanide", "Strychnine", "Arsenic", "Lead"],
    correctIndex: 2,
  },
  {
    topic: "Toxicology & Chemistry",
    prompt: "Gunshot residue swabbed from a shooter's hand is tested mainly for particles of:",
    options: [
      "Copper, zinc and tin",
      "Sulphur, saltpetre and charcoal",
      "Iron, nickel and cobalt",
      "Lead, barium and antimony",
    ],
    correctIndex: 3,
  },
  // Firearms & Ballistics
  {
    topic: "Firearms & Ballistics",
    prompt: "The unique striation marks that link a fired bullet to one specific gun are engraved by the barrel's:",
    options: [
      "Rifling — its lands and grooves",
      "Outer bluing",
      "Serial number stamp",
      "Magazine spring",
    ],
    correctIndex: 0,
  },
  {
    topic: "Firearms & Ballistics",
    prompt: "A shotgun's choke mainly controls:",
    options: [
      "The colour of the flash",
      "The spread of the pellet pattern",
      "The sound of the shot",
      "The weight of the gun",
    ],
    correctIndex: 1,
  },
  {
    topic: "Firearms & Ballistics",
    prompt: "The calibre of a firearm refers to:",
    options: [
      "Its total length",
      "The weight of its bullet",
      "The internal diameter of its barrel bore",
      "The year it was made",
    ],
    correctIndex: 2,
  },
  {
    topic: "Firearms & Ballistics",
    prompt: "Unburnt-powder 'tattooing' (stippling) around an entry wound tells the examiner that the shot was fired:",
    options: [
      "From over 3 metres away",
      "With a silencer fitted",
      "Through a pillow",
      "From close range",
    ],
    correctIndex: 3,
  },
  {
    topic: "Firearms & Ballistics",
    prompt: "Compared with an entry hole, a bullet's exit wound is usually:",
    options: [
      "Larger and more irregular",
      "Always smaller and round",
      "Surrounded by soot",
      "Impossible to find",
    ],
    correctIndex: 0,
  },
  // Death Investigation & Law
  {
    topic: "Death Investigation & Law",
    prompt: "Rigor mortis is the post-mortem:",
    options: [
      "Cooling of the body",
      "Stiffening of the muscles",
      "Settling of blood in dependent parts",
      "Green discoloration of the abdomen",
    ],
    correctIndex: 1,
  },
  {
    topic: "Death Investigation & Law",
    prompt: "Livor mortis (hypostasis) appears as:",
    options: [
      "Blisters on the skin",
      "Maggots near wounds",
      "Bluish-purple discoloration where blood pools after death",
      "Brittle, dried skin",
    ],
    correctIndex: 2,
  },
  {
    topic: "Death Investigation & Law",
    prompt: "A forensic entomologist estimates the post-mortem interval mainly by studying:",
    options: [
      "Soil bacteria under the body",
      "The victim's stomach contents",
      "Rigor in the jaw",
      "The age and species of insects — especially blowflies — on the body",
    ],
    correctIndex: 3,
  },
  {
    topic: "Death Investigation & Law",
    prompt: "Which of the following is NOT a manner of death?",
    options: ["Cardiac arrest", "Natural", "Accidental", "Homicidal"],
    correctIndex: 0,
  },
  {
    topic: "Death Investigation & Law",
    prompt: "The word 'forensic' comes from the Latin 'forensis', meaning:",
    options: [
      "Hidden or secret",
      "Of the forum — fit for public court debate",
      "Of the dead",
      "Sharp or cutting",
    ],
    correctIndex: 1,
  },
  // ---- Extended bank: every attempt draws 5 per exhibit at random, so the
  // 30-question paper is freshly mixed from this larger pool each time. ----
  // Crime Scene Investigation (extended)
  {
    topic: "Crime Scene Investigation",
    prompt: "Crime-scene photography is normally shot in which order?",
    options: [
      "Close-up first, then overall views",
      "Only close-ups — overall views waste film",
      "Overall views, then mid-range, then close-ups with a scale",
      "Whatever order the photographer prefers",
    ],
    correctIndex: 2,
  },
  {
    topic: "Crime Scene Investigation",
    prompt: "In a crime-scene sketch, the triangulation method fixes an object's position by measuring from:",
    options: [
      "The photographer's tripod",
      "The nearest window",
      "Two fixed reference points",
      "The centre of the room only",
    ],
    correctIndex: 2,
  },
  {
    topic: "Crime Scene Investigation",
    prompt: "A 'cast-off' bloodstain pattern is produced when:",
    options: [
      "Blood is flung from a swinging weapon or limb",
      "Blood drips straight down from a wound",
      "A victim coughs blood onto a wall",
      "Blood pools under a body",
    ],
    correctIndex: 0,
  },
  {
    topic: "Crime Scene Investigation",
    prompt: "Analysts stretch strings through bloodstain impact angles to find the blood's:",
    options: ["Blood group", "Area of origin", "Age in hours", "DNA profile"],
    correctIndex: 1,
  },
  {
    topic: "Crime Scene Investigation",
    prompt: "A suspect's hands are bagged in paper after a shooting mainly to:",
    options: [
      "Keep them warm",
      "Stop him touching anything",
      "Preserve gunshot residue for testing",
      "Hide his fingerprints from cameras",
    ],
    correctIndex: 2,
  },
  {
    topic: "Crime Scene Investigation",
    prompt: "A dusty footwear impression on a smooth floor is best lifted with:",
    options: [
      "A wet mop",
      "A vacuum cleaner",
      "Sticky tape pressed hard",
      "An electrostatic or gelatin lifter",
    ],
    correctIndex: 3,
  },
  {
    topic: "Crime Scene Investigation",
    prompt: "Suspected accelerant-soaked debris from an arson scene is sealed in airtight metal cans because:",
    options: [
      "It stops volatile vapours escaping before analysis",
      "Plastic would melt in the lab",
      "Metal cans are fireproof",
      "Cans are cheaper than bags",
    ],
    correctIndex: 0,
  },
  {
    topic: "Crime Scene Investigation",
    prompt: "Radial cracks in a pane of glass:",
    options: [
      "Form only in bulletproof glass",
      "Radiate outward from the point of impact",
      "Always appear after concentric cracks",
      "Prove the glass was broken from inside",
    ],
    correctIndex: 1,
  },
  {
    topic: "Crime Scene Investigation",
    prompt: "A small room is divided into sections and each is searched separately. This is the:",
    options: ["Strip search", "Spiral search", "Zone (quadrant) search", "Wheel search"],
    correctIndex: 2,
  },
  {
    topic: "Crime Scene Investigation",
    prompt: "An alternate light source (ALS) at a scene is used to make which evidence fluoresce?",
    options: [
      "Metal fragments",
      "Gunpowder grains",
      "Glass shards",
      "Semen, fibres and some body fluids",
    ],
    correctIndex: 3,
  },
  {
    topic: "Crime Scene Investigation",
    prompt: "Known samples taken from a victim or suspect for comparison with scene evidence are called:",
    options: ["Reference (known) standards", "Control blanks", "Duplicates", "Exhibits"],
    correctIndex: 0,
  },
  {
    topic: "Crime Scene Investigation",
    prompt: "A seized mobile phone is placed in a Faraday bag to:",
    options: [
      "Charge its battery",
      "Block signals so it cannot be wiped remotely",
      "Protect the screen from scratches",
      "Amplify its GPS signal",
    ],
    correctIndex: 1,
  },
  {
    topic: "Crime Scene Investigation",
    prompt: "Numbered evidence markers are placed beside items before photography so that:",
    options: [
      "The scene looks professional",
      "Items are not touched by gloves",
      "Each item's position is recorded and identifiable in photos",
      "The press can count the evidence",
    ],
    correctIndex: 2,
  },
  {
    topic: "Crime Scene Investigation",
    prompt: "Crime-scene reconstruction aims to determine:",
    options: [
      "The suspect's motive only",
      "Which officer arrived first",
      "The exact time on every clock",
      "The sequence of events that produced the scene",
    ],
    correctIndex: 3,
  },
  {
    topic: "Crime Scene Investigation",
    prompt: "Loose hairs and fibres on a victim's clothing are best collected by:",
    options: [
      "Tape-lifting or careful picking with forceps",
      "Shaking the clothing outdoors",
      "Washing the clothing first",
      "Brushing them into a dustpan",
    ],
    correctIndex: 0,
  },
  // Fingerprints & Impressions (extended)
  {
    topic: "Fingerprints & Impressions",
    prompt: "The three basic fingerprint pattern families are:",
    options: [
      "Spiral, circle and wave",
      "Loop, whorl and arch",
      "Delta, core and ridge",
      "Plain, tented and double",
    ],
    correctIndex: 1,
  },
  {
    topic: "Fingerprints & Impressions",
    prompt: "The ridge characteristics examiners compare — ridge endings and bifurcations — are called:",
    options: ["Deltas", "Cores", "Minutiae", "Pores"],
    correctIndex: 2,
  },
  {
    topic: "Fingerprints & Impressions",
    prompt: "A loop pattern has how many deltas?",
    options: ["None", "One", "Two", "Four"],
    correctIndex: 1,
  },
  {
    topic: "Fingerprints & Impressions",
    prompt: "A fingerprint left in soft putty or wax, visible as an indentation, is a:",
    options: ["Plastic print", "Patent print", "Latent print", "Digital print"],
    correctIndex: 0,
  },
  {
    topic: "Fingerprints & Impressions",
    prompt: "Iodine-fumed fingerprints must be photographed immediately because they:",
    options: [
      "Turn permanently black",
      "Fade quickly as the iodine sublimes away",
      "Dissolve the paper",
      "Become radioactive",
    ],
    correctIndex: 1,
  },
  {
    topic: "Fingerprints & Impressions",
    prompt: "Ninhydrin reacts with amino acids in sweat to give a product known as:",
    options: ["Marquis purple", "Prussian blue", "Ruhemann's purple", "Silver mirror"],
    correctIndex: 2,
  },
  {
    topic: "Fingerprints & Impressions",
    prompt: "DFO is used on paper because the prints it develops:",
    options: [
      "Turn bright red",
      "Smell of almonds",
      "Rise above the surface",
      "Fluoresce under laser or alternate light",
    ],
    correctIndex: 3,
  },
  {
    topic: "Fingerprints & Impressions",
    prompt: "The ACE-V method used by fingerprint examiners stands for:",
    options: [
      "Analysis, Comparison, Evaluation, Verification",
      "Analyse, Collect, Examine, Verify",
      "Assess, Count, Exclude, Validate",
      "Automated Comparison and Evaluation — Verified",
    ],
    correctIndex: 0,
  },
  {
    topic: "Fingerprints & Impressions",
    prompt: "Fingerprints are considered permanent because ridge patterns:",
    options: [
      "Regrow identically after deep burns",
      "Form before birth and remain unchanged through life",
      "Are copied from parents",
      "Change only every ten years",
    ],
    correctIndex: 1,
  },
  {
    topic: "Fingerprints & Impressions",
    prompt: "Which British official pioneered fingerprint use for identification in India in the 19th century?",
    options: ["Francis Galton", "Edward Henry", "William Herschel", "Henry Faulds"],
    correctIndex: 2,
  },
  {
    topic: "Fingerprints & Impressions",
    prompt: "The Henry classification system sorts fingerprint records mainly by:",
    options: [
      "Ridge counts on the thumbs only",
      "Palm size",
      "The person's blood group",
      "Whorl patterns across the ten fingers",
    ],
    correctIndex: 3,
  },
  {
    topic: "Fingerprints & Impressions",
    prompt: "Small particle reagent (SPR) is the method of choice for latent prints on:",
    options: ["Wet, non-porous surfaces", "Dry paper", "Human skin", "Cloth"],
    correctIndex: 0,
  },
  {
    topic: "Fingerprints & Impressions",
    prompt: "Prints on the sticky side of adhesive tape are best developed with:",
    options: ["Black powder", "Sticky-side powder or gentian violet", "Ninhydrin", "Iodine fuming"],
    correctIndex: 1,
  },
  {
    topic: "Fingerprints & Impressions",
    prompt: "A whorl pattern is recognised by having:",
    options: ["No delta", "One delta", "Two or more deltas", "Only ridge endings"],
    correctIndex: 2,
  },
  {
    topic: "Fingerprints & Impressions",
    prompt: "Magnetic fingerprint powder is applied with a magnetic applicator mainly to avoid:",
    options: [
      "Static electricity",
      "Colouring the surface",
      "Using too much powder",
      "Damaging delicate prints with brush strokes",
    ],
    correctIndex: 3,
  },
  // Forensic Biology & DNA (extended)
  {
    topic: "Forensic Biology & DNA",
    prompt: "Modern forensic DNA profiles are built mainly by measuring:",
    options: [
      "Short tandem repeats (STRs)",
      "Whole chromosomes",
      "Blood-group antigens",
      "Hair colour genes",
    ],
    correctIndex: 0,
  },
  {
    topic: "Forensic Biology & DNA",
    prompt: "In the lab, electrophoresis separates DNA fragments by:",
    options: ["Colour", "Size", "Temperature", "Magnetism"],
    correctIndex: 1,
  },
  {
    topic: "Forensic Biology & DNA",
    prompt: "Y-STR analysis is especially useful because it traces:",
    options: [
      "The maternal line",
      "Blood group",
      "The male (paternal) line",
      "Age of the donor",
    ],
    correctIndex: 2,
  },
  {
    topic: "Forensic Biology & DNA",
    prompt: "The ABO blood-group system was discovered by:",
    options: ["Alec Jeffreys", "Robert Koch", "Louis Pasteur", "Karl Landsteiner"],
    correctIndex: 3,
  },
  {
    topic: "Forensic Biology & DNA",
    prompt: "For red-cell transfusion, the universal donor group is:",
    options: ["O negative", "AB positive", "A positive", "B negative"],
    correctIndex: 0,
  },
  {
    topic: "Forensic Biology & DNA",
    prompt: "A positive acid-phosphatase test on a stain suggests the presence of:",
    options: ["Blood", "Semen", "Saliva", "Urine"],
    correctIndex: 1,
  },
  {
    topic: "Forensic Biology & DNA",
    prompt: "Nuclear DNA is most reliably obtained from a hair when it has:",
    options: [
      "A bleached tip",
      "A split end",
      "A root with follicular tissue attached",
      "No pigment",
    ],
    correctIndex: 2,
  },
  {
    topic: "Forensic Biology & DNA",
    prompt: "The precipitin test on a bloodstain determines:",
    options: [
      "How old the stain is",
      "The direction of travel",
      "The blood group",
      "Whether the blood is human or from another species",
    ],
    correctIndex: 3,
  },
  {
    topic: "Forensic Biology & DNA",
    prompt: "The amelogenin marker in a DNA profile is used to determine:",
    options: ["Sex of the donor", "Eye colour", "Age", "Ancestry"],
    correctIndex: 0,
  },
  {
    topic: "Forensic Biology & DNA",
    prompt: "'Touch DNA' refers to DNA recovered from:",
    options: [
      "Blood left at a scene",
      "Skin cells shed by handling an object",
      "Fingerprints only",
      "Sweat glands",
    ],
    correctIndex: 1,
  },
  {
    topic: "Forensic Biology & DNA",
    prompt: "Mitochondrial DNA is preferred for old bones and hair shafts because it:",
    options: [
      "Is unique to each person",
      "Never mutates",
      "Exists in many copies per cell, so some survives degradation",
      "Is easier to photograph",
    ],
    correctIndex: 2,
  },
  {
    topic: "Forensic Biology & DNA",
    prompt: "In a paternity test, at each marker the child's profile must contain:",
    options: [
      "Two alleles from the mother",
      "One allele matching the mother and one matching the father",
      "Only alleles from the father",
      "Alleles identical to a sibling",
    ],
    correctIndex: 1,
  },
  {
    topic: "Forensic Biology & DNA",
    prompt: "A presumptive test for saliva looks for the enzyme:",
    options: ["Amylase", "Lipase", "Pepsin", "Urease"],
    correctIndex: 0,
  },
  {
    topic: "Forensic Biology & DNA",
    prompt: "Before STRs, forensic DNA typing commonly used which slower method?",
    options: ["Sequencing of whole genomes", "RFLP analysis", "Blood grouping", "Chromatography"],
    correctIndex: 1,
  },
  {
    topic: "Forensic Biology & DNA",
    prompt: "Teeth and dense bone are prized for identifying decomposed remains because they:",
    options: [
      "Float in water",
      "Contain no bacteria",
      "Protect DNA from decay better than soft tissue",
      "Change colour with age",
    ],
    correctIndex: 2,
  },
  // Toxicology & Chemistry (extended)
  {
    topic: "Toxicology & Chemistry",
    prompt: "In India, the legal blood-alcohol limit for driving is:",
    options: ["30 mg per 100 ml of blood", "80 mg per 100 ml", "Zero tolerance for all", "150 mg per 100 ml"],
    correctIndex: 0,
  },
  {
    topic: "Toxicology & Chemistry",
    prompt: "Carbon-monoxide poisoning characteristically gives the blood and lividity a:",
    options: ["Cherry-red colour", "Dark blue colour", "Green colour", "Pale yellow colour"],
    correctIndex: 0,
  },
  {
    topic: "Toxicology & Chemistry",
    prompt: "Cyanide kills mainly by:",
    options: [
      "Dissolving red blood cells",
      "Blocking cells from using oxygen (cytochrome c oxidase inhibition)",
      "Paralysing the heart muscle directly",
      "Destroying the liver",
    ],
    correctIndex: 1,
  },
  {
    topic: "Toxicology & Chemistry",
    prompt: "Organophosphate pesticides poison by inhibiting the enzyme:",
    options: ["Amylase", "Lipase", "Acetylcholinesterase", "Catalase"],
    correctIndex: 2,
  },
  {
    topic: "Toxicology & Chemistry",
    prompt: "White transverse bands (Mees' lines) on the nails are a classic sign of chronic poisoning by:",
    options: ["Lead", "Cyanide", "Mercury", "Arsenic"],
    correctIndex: 3,
  },
  {
    topic: "Toxicology & Chemistry",
    prompt: "In drug testing, an immunoassay screen is normally confirmed by:",
    options: ["GC-MS (gas chromatography–mass spectrometry)", "A second colour test", "Microscopy", "A breath test"],
    correctIndex: 0,
  },
  {
    topic: "Toxicology & Chemistry",
    prompt: "Chromatography identifies substances in a mixture by separating them according to:",
    options: [
      "Their weight only",
      "How they move through a stationary phase",
      "Their colour",
      "Their boiling point only",
    ],
    correctIndex: 1,
  },
  {
    topic: "Toxicology & Chemistry",
    prompt: "Vitreous humour from the eye is sampled at autopsy because it:",
    options: [
      "Is easy to reach",
      "Contains no drugs",
      "Resists post-mortem change and reflects blood chemistry",
      "Shows the time of death directly",
    ],
    correctIndex: 2,
  },
  {
    topic: "Toxicology & Chemistry",
    prompt: "Hair drug testing can reveal drug use over a window of roughly:",
    options: ["A few hours", "One day", "Months", "Ten years"],
    correctIndex: 2,
  },
  {
    topic: "Toxicology & Chemistry",
    prompt: "Compared with blood, urine generally keeps detectable drugs for:",
    options: ["A shorter time", "A longer time", "Exactly the same time", "No time at all"],
    correctIndex: 1,
  },
  {
    topic: "Toxicology & Chemistry",
    prompt: "The specific antidote used to reverse an opioid overdose is:",
    options: ["Atropine", "Naloxone", "Flumazenil", "Activated charcoal"],
    correctIndex: 1,
  },
  {
    topic: "Toxicology & Chemistry",
    prompt: "Methanol poisoning can cause blindness because it is metabolised to:",
    options: ["Acetic acid", "Lactic acid", "Formic acid", "Oxalic acid"],
    correctIndex: 2,
  },
  {
    topic: "Toxicology & Chemistry",
    prompt: "The Marquis reagent, turning purple, is a presumptive field test for:",
    options: ["Cocaine", "Alcohol", "Cannabis", "Opiates such as morphine and heroin"],
    correctIndex: 3,
  },
  {
    topic: "Toxicology & Chemistry",
    prompt: "'Post-mortem redistribution' means that after death, drug levels in blood:",
    options: [
      "Can change as drugs diffuse from tissues into blood",
      "Always fall to zero",
      "Stay perfectly constant",
      "Match urine levels",
    ],
    correctIndex: 0,
  },
  {
    topic: "Toxicology & Chemistry",
    prompt: "Ethylene glycol, the toxic ingredient in antifreeze, chiefly destroys the:",
    options: ["Lungs", "Kidneys", "Spleen", "Pancreas"],
    correctIndex: 1,
  },
  // Firearms & Ballistics (extended)
  {
    topic: "Firearms & Ballistics",
    prompt: "External ballistics studies the bullet:",
    options: [
      "Inside the barrel",
      "After it strikes the target",
      "In flight between muzzle and target",
      "During manufacture",
    ],
    correctIndex: 2,
  },
  {
    topic: "Firearms & Ballistics",
    prompt: "The firing pin leaves its impression on the cartridge's:",
    options: ["Bullet tip", "Rim only", "Case neck", "Primer"],
    correctIndex: 3,
  },
  {
    topic: "Firearms & Ballistics",
    prompt: "Breech-face marks on a fired cartridge case are valuable because they:",
    options: [
      "Can link the case to one specific firearm",
      "Show the calibre",
      "Date the ammunition",
      "Reveal the shooter's fingerprints",
    ],
    correctIndex: 0,
  },
  {
    topic: "Firearms & Ballistics",
    prompt: "The comparison microscope lets an examiner:",
    options: [
      "Measure muzzle velocity",
      "See two bullets side by side in one field of view",
      "Photograph a whole room",
      "Count gunpowder grains",
    ],
    correctIndex: 1,
  },
  {
    topic: "Firearms & Ballistics",
    prompt: "A dark 'bullet wipe' ring around an entry hole is made of:",
    options: [
      "Burnt skin",
      "Dried blood only",
      "Lubricant, lead and debris wiped off the bullet",
      "Cloth fibres",
    ],
    correctIndex: 2,
  },
  {
    topic: "Firearms & Ballistics",
    prompt: "A muzzle imprint and stellate (star-shaped) tearing around a head wound suggest:",
    options: [
      "A distant shot",
      "A ricochet",
      "A shotgun pellet",
      "A contact shot",
    ],
    correctIndex: 3,
  },
  {
    topic: "Firearms & Ballistics",
    prompt: "The headstamp on the base of a cartridge case usually shows:",
    options: [
      "Manufacturer and calibre",
      "The owner's name",
      "The date it was fired",
      "The gun's serial number",
    ],
    correctIndex: 0,
  },
  {
    topic: "Firearms & Ballistics",
    prompt: "A filed-off gun serial number can sometimes be restored by:",
    options: [
      "Heating the metal red-hot",
      "Acid etching, which reveals the disturbed metal beneath",
      "Polishing with sandpaper",
      "X-raying the barrel",
    ],
    correctIndex: 1,
  },
  {
    topic: "Firearms & Ballistics",
    prompt: "Hollow-point bullets are designed to:",
    options: [
      "Travel faster",
      "Pierce armour",
      "Expand on impact",
      "Make less noise",
    ],
    correctIndex: 2,
  },
  {
    topic: "Firearms & Ballistics",
    prompt: "Extractor and ejector marks are found on:",
    options: ["The bullet", "The shooter's hand", "The target", "The fired cartridge case"],
    correctIndex: 3,
  },
  {
    topic: "Firearms & Ballistics",
    prompt: "Estimating shotgun range from pellet spread requires the examiner to:",
    options: [
      "Test-fire the same gun and ammunition at known distances",
      "Weigh the pellets",
      "Measure the barrel length",
      "Count the pellets in the body",
    ],
    correctIndex: 0,
  },
  {
    topic: "Firearms & Ballistics",
    prompt: "Rifling twist is expressed as the distance over which the bullet makes:",
    options: ["One full rotation", "A half turn", "Ten rotations", "No rotation"],
    correctIndex: 0,
  },
  {
    topic: "Firearms & Ballistics",
    prompt: "A bullet that strikes a hard surface and deflects is said to:",
    options: ["Tumble", "Fragment", "Ricochet", "Yaw"],
    correctIndex: 2,
  },
  {
    topic: "Firearms & Ballistics",
    prompt: "The wad found near a shotgun wound helps identify:",
    options: [
      "The shooter's height",
      "The victim's blood group",
      "The time of the shot",
      "The gauge and type of shotshell used",
    ],
    correctIndex: 3,
  },
  {
    topic: "Firearms & Ballistics",
    prompt: "Trajectory rods or lasers at a shooting scene are used to establish:",
    options: [
      "The path and angle of the bullet's flight",
      "The bullet's composition",
      "The gun's owner",
      "The number of shots fired",
    ],
    correctIndex: 0,
  },
  // Death Investigation & Law (extended)
  {
    topic: "Death Investigation & Law",
    prompt: "Algor mortis refers to the post-mortem:",
    options: ["Stiffening", "Cooling of the body", "Blood settling", "Decomposition gas"],
    correctIndex: 1,
  },
  {
    topic: "Death Investigation & Law",
    prompt: "An inquest into an unnatural death in India is primarily conducted to establish:",
    options: [
      "Who is guilty",
      "The punishment",
      "The apparent cause and circumstances of death",
      "Compensation for the family",
    ],
    correctIndex: 2,
  },
  {
    topic: "Death Investigation & Law",
    prompt: "'Cause of death' and 'manner of death' differ in that manner describes:",
    options: [
      "The disease involved",
      "The organ that failed",
      "The time of death",
      "The circumstances — natural, accident, suicide or homicide",
    ],
    correctIndex: 3,
  },
  {
    topic: "Death Investigation & Law",
    prompt: "A ligature mark that runs obliquely upward and is incomplete is more typical of:",
    options: ["Hanging", "Strangulation", "Drowning", "Suffocation"],
    correctIndex: 0,
  },
  {
    topic: "Death Investigation & Law",
    prompt: "The diatom test supports a diagnosis of drowning by finding diatoms in:",
    options: [
      "The hair",
      "Closed organs such as bone marrow",
      "The stomach only",
      "The fingernails",
    ],
    correctIndex: 1,
  },
  {
    topic: "Death Investigation & Law",
    prompt: "Soot in the airways of a burnt body indicates the victim:",
    options: [
      "Died before the fire",
      "Was burned with petrol",
      "Was breathing during the fire",
      "Had asthma",
    ],
    correctIndex: 2,
  },
  {
    topic: "Death Investigation & Law",
    prompt: "The 'pugilistic attitude' of a burnt body is caused by:",
    options: [
      "The victim fighting the fire",
      "Water poured on the body",
      "Rigor mortis alone",
      "Heat coagulating and contracting the muscles",
    ],
    correctIndex: 3,
  },
  {
    topic: "Death Investigation & Law",
    prompt: "Adipocere — a waxy substance on a corpse — forms in:",
    options: ["Moist environments", "Dry desert air", "Freezing conditions", "Sealed coffins only"],
    correctIndex: 0,
  },
  {
    topic: "Death Investigation & Law",
    prompt: "Mummification of a body is favoured by:",
    options: ["Humid swamps", "Hot, dry conditions", "Deep water", "Cold storage"],
    correctIndex: 1,
  },
  {
    topic: "Death Investigation & Law",
    prompt: "In a criminal trial, the prosecution must prove guilt:",
    options: [
      "On the balance of probabilities",
      "Beyond reasonable doubt",
      "By majority vote",
      "With one eyewitness",
    ],
    correctIndex: 1,
  },
  {
    topic: "Death Investigation & Law",
    prompt: "A dying declaration is admitted in court mainly because:",
    options: [
      "It is always recorded on video",
      "It needs no cross-examination",
      "Doctors certify it",
      "A person at the point of death is presumed to speak the truth",
    ],
    correctIndex: 3,
  },
  {
    topic: "Death Investigation & Law",
    prompt: "Exhumation is the lawful:",
    options: [
      "Digging up of a buried body for examination",
      "Cremation of a body",
      "Embalming process",
      "Identification parade",
    ],
    correctIndex: 0,
  },
  {
    topic: "Death Investigation & Law",
    prompt: "Cadaveric spasm is:",
    options: [
      "Stiffening that begins in the jaw",
      "Instantaneous stiffening at the moment of death, often gripping an object",
      "A sign of poisoning",
      "Muscle twitching after death",
    ],
    correctIndex: 1,
  },
  {
    topic: "Death Investigation & Law",
    prompt: "The hydrostatic (floatation) test on a newborn's lungs helps decide whether the baby:",
    options: [
      "Was premature",
      "Had a heart defect",
      "Breathed after birth",
      "Was male or female",
    ],
    correctIndex: 2,
  },
  {
    topic: "Death Investigation & Law",
    prompt: "Undigested food in the stomach mainly helps estimate:",
    options: [
      "The cause of death",
      "Whether poison was used",
      "The victim's identity",
      "The time since the last meal, and so the time of death",
    ],
    correctIndex: 3,
  },
];

export const Actions = {
  getStats: defineAction({
    description: "Returns headline counts for the homepage: competitions, questions in the bank, and total participants.",
    request: z.object({}),
    response: z.object({
      competitions: z.number(),
      questions: z.number(),
      participants: z.number(),
      liveNow: z.number(),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const quizzes = await db.select().from(schema.quizzes);
      const questions = await db.select({ id: schema.questions.id }).from(schema.questions);
      const attempts = await db.select({ id: schema.attempts.id }).from(schema.attempts);
      return {
        competitions: quizzes.filter((q) => q.status !== "draft").length,
        questions: questions.length,
        participants: attempts.length,
        liveNow: quizzes.filter((q) => q.status === "live").length,
      };
    },
  }),

  listCompetitions: defineAction({
    description: "Lists published competitions (live and closed) with question counts, participant counts, and schedule — never any answers.",
    request: z.object({}),
    response: z.object({ competitions: z.array(quizPublic) }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.quizzes)
        .orderBy(desc(schema.quizzes.createdAt));
      const published = rows.filter((q) => q.status !== "draft");
      return { competitions: await enrichQuizzes(db, published) };
    },
  }),

  getLeaderboard: defineAction({
    description: "Returns the ranked results for one competition: submitted attempts by score, fastest first on ties.",
    request: z.object({ quizId: z.number().int().positive() }),
    response: z.object({
      quizTitle: z.string(),
      quizStatus: z.enum(["draft", "live", "closed"]),
      entries: z.array(
        z.object({
          attemptId: z.number(),
          participantName: z.string(),
          idLabel: z.string(),
          score: z.number(),
          totalPoints: z.number(),
          timeUsedSeconds: z.number(),
          violationCount: z.number(),
        }),
      ),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const quiz = await getQuizOrThrow(db, args.quizId);
      const rows = await db
        .select()
        .from(schema.attempts)
        .where(eq(schema.attempts.quizId, args.quizId));
      const entries = rows
        .filter((a) => a.status === "submitted" && a.score !== null && a.submittedAt)
        .map((a) => ({
          attemptId: a.id,
          participantName: a.participantName,
          idLabel: a.idLabel,
          score: a.score ?? 0,
          totalPoints: a.totalPoints,
          timeUsedSeconds: Math.max(
            0,
            Math.round(((a.submittedAt?.getTime() ?? a.startedAt.getTime()) - a.startedAt.getTime()) / 1000),
          ),
          violationCount: a.violationCount,
        }))
        .sort((x, y) => y.score - x.score || x.timeUsedSeconds - y.timeUsedSeconds);
      return { quizTitle: quiz.title, quizStatus: quiz.status, entries };
    },
  }),

  // ---------------- Organizer console ----------------

  listQuizzesAdmin: defineAction({
    description: "Lists every quiz including drafts, with access codes, for the organizer console.",
    request: z.object({}),
    response: z.object({ quizzes: z.array(quizAdmin) }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.quizzes)
        .orderBy(desc(schema.quizzes.createdAt));
      const enriched = await enrichQuizzes(db, rows);
      const byId = new Map(rows.map((r) => [r.id, r.accessCode]));
      return {
        quizzes: enriched.map((q) => ({ ...q, accessCode: byId.get(q.id) ?? "" })),
      };
    },
  }),

  createQuiz: defineAction({
    description: "Creates a competition in draft status with a fresh server-generated access code.",
    request: z.object(quizSettingsInput),
    response: z.object({ quiz: quizAdmin }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const accessCode = await freshAccessCode(db);
      const [row] = await db
        .insert(schema.quizzes)
        .values({
          title: args.title,
          description: args.description,
          category: args.category,
          status: "draft",
          accessCode,
          durationMinutes: args.durationMinutes,
          perQuestionSeconds: args.perQuestionSeconds,
          negativeMarks: args.negativeMarks,
          maxViolations: args.maxViolations,
          shuffleQuestions: args.shuffleQuestions,
          shuffleOptions: args.shuffleOptions,
          opensAt: parseDate(args.opensAt),
          closesAt: parseDate(args.closesAt),
        })
        .returning();
      if (!row) throw new Error("createQuiz: insert returned no rows");
      ctx.invalidateQueries();
      const [enriched] = await enrichQuizzes(db, [row]);
      if (!enriched) throw new Error("createQuiz: could not read back the new quiz");
      return { quiz: { ...enriched, accessCode } };
    },
  }),

  updateQuiz: defineAction({
    description: "Updates a competition's details and integrity settings.",
    request: z.object({ quizId: z.number().int().positive(), ...quizSettingsInput }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await getQuizOrThrow(db, args.quizId);
      await db
        .update(schema.quizzes)
        .set({
          title: args.title,
          description: args.description,
          category: args.category,
          durationMinutes: args.durationMinutes,
          perQuestionSeconds: args.perQuestionSeconds,
          negativeMarks: args.negativeMarks,
          maxViolations: args.maxViolations,
          shuffleQuestions: args.shuffleQuestions,
          shuffleOptions: args.shuffleOptions,
          opensAt: parseDate(args.opensAt),
          closesAt: parseDate(args.closesAt),
        })
        .where(eq(schema.quizzes.id, args.quizId));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  setQuizStatus: defineAction({
    description: "Moves a competition between draft, live, and closed. Going live requires at least one question.",
    request: z.object({
      quizId: z.number().int().positive(),
      status: z.enum(["draft", "live", "closed"]),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await getQuizOrThrow(db, args.quizId);
      if (args.status === "live") {
        const qs = await db
          .select({ id: schema.questions.id })
          .from(schema.questions)
          .where(eq(schema.questions.quizId, args.quizId));
        if (qs.length === 0) {
          throw new Error("Add at least one question before publishing this competition.");
        }
      }
      await db
        .update(schema.quizzes)
        .set({ status: args.status })
        .where(eq(schema.quizzes.id, args.quizId));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  regenerateAccessCode: defineAction({
    description: "Issues a new access code for a competition, invalidating the old one for future joins.",
    request: z.object({ quizId: z.number().int().positive() }),
    response: z.object({ accessCode: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await getQuizOrThrow(db, args.quizId);
      const accessCode = await freshAccessCode(db);
      await db
        .update(schema.quizzes)
        .set({ accessCode })
        .where(eq(schema.quizzes.id, args.quizId));
      ctx.invalidateQueries();
      return { accessCode };
    },
  }),

  deleteQuiz: defineAction({
    description: "Deletes a competition together with its questions, attempts, and integrity log.",
    request: z.object({ quizId: z.number().int().positive() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db.batch([
        db.delete(schema.violations).where(eq(schema.violations.quizId, args.quizId)),
        db.delete(schema.attempts).where(eq(schema.attempts.quizId, args.quizId)),
        db.delete(schema.questions).where(eq(schema.questions.quizId, args.quizId)),
        db.delete(schema.quizzes).where(eq(schema.quizzes.id, args.quizId)),
      ]);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  listQuestions: defineAction({
    description: "Lists a competition's full question bank, including correct answers, for the organizer console.",
    request: z.object({ quizId: z.number().int().positive() }),
    response: z.object({ questions: z.array(questionAdmin) }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await getQuizOrThrow(db, args.quizId);
      const rows = await db
        .select()
        .from(schema.questions)
        .where(eq(schema.questions.quizId, args.quizId))
        .orderBy(asc(schema.questions.sortOrder), asc(schema.questions.id));
      return { questions: rows.map(toQuestionAdmin) };
    },
  }),

  addQuestion: defineAction({
    description: "Adds a multiple-choice question to a competition's bank.",
    request: z.object({
      quizId: z.number().int().positive(),
      topic: z.string().trim().max(80).default(""),
      prompt: z.string().trim().min(1).max(2000),
      options: z.array(z.string().trim().min(1).max(500)).min(2).max(6),
      correctIndex: z.number().int().min(0).max(5),
      points: z.number().int().min(1).max(100).default(1),
    }),
    response: z.object({ question: questionAdmin }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await getQuizOrThrow(db, args.quizId);
      if (args.correctIndex >= args.options.length) {
        throw new Error("The correct option must be one of the options listed.");
      }
      const existing = await db
        .select({ id: schema.questions.id })
        .from(schema.questions)
        .where(eq(schema.questions.quizId, args.quizId));
      const [row] = await db
        .insert(schema.questions)
        .values({
          quizId: args.quizId,
          topic: args.topic,
          prompt: args.prompt,
          optionsJson: JSON.stringify(args.options),
          correctIndex: args.correctIndex,
          points: args.points,
          sortOrder: existing.length,
        })
        .returning();
      if (!row) throw new Error("addQuestion: insert returned no rows");
      ctx.invalidateQueries();
      return { question: toQuestionAdmin(row) };
    },
  }),

  updateQuestion: defineAction({
    description: "Edits a question in the bank.",
    request: z.object({
      questionId: z.number().int().positive(),
      topic: z.string().trim().max(80).default(""),
      prompt: z.string().trim().min(1).max(2000),
      options: z.array(z.string().trim().min(1).max(500)).min(2).max(6),
      correctIndex: z.number().int().min(0).max(5),
      points: z.number().int().min(1).max(100).default(1),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      if (args.correctIndex >= args.options.length) {
        throw new Error("The correct option must be one of the options listed.");
      }
      await db
        .update(schema.questions)
        .set({
          topic: args.topic,
          prompt: args.prompt,
          optionsJson: JSON.stringify(args.options),
          correctIndex: args.correctIndex,
          points: args.points,
        })
        .where(eq(schema.questions.id, args.questionId));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteQuestion: defineAction({
    description: "Removes a question from the bank.",
    request: z.object({ questionId: z.number().int().positive() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.questions).where(eq(schema.questions.id, args.questionId));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  listAttempts: defineAction({
    description: "Lists every attempt at a competition for the organizer's live monitor, newest first.",
    request: z.object({ quizId: z.number().int().positive() }),
    response: z.object({
      attempts: z.array(
        z.object({
          attemptId: z.number(),
          participantName: z.string(),
          idLabel: z.string(),
          status: z.enum(["active", "submitted", "disqualified"]),
          score: z.number().nullable(),
          totalPoints: z.number(),
          violationCount: z.number(),
          startedAt: z.string(),
          submittedAt: z.string().nullable(),
        }),
      ),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.attempts)
        .where(eq(schema.attempts.quizId, args.quizId))
        .orderBy(desc(schema.attempts.startedAt));
      return {
        attempts: rows.map((a) => ({
          attemptId: a.id,
          participantName: a.participantName,
          idLabel: a.idLabel,
          status: a.status,
          score: a.score,
          totalPoints: a.totalPoints,
          violationCount: a.violationCount,
          startedAt: a.startedAt.toISOString(),
          submittedAt: a.submittedAt?.toISOString() ?? null,
        })),
      };
    },
  }),

  listViolations: defineAction({
    description: "Returns the integrity log for a competition, newest first, for the organizer's monitor.",
    request: z.object({ quizId: z.number().int().positive() }),
    response: z.object({
      violations: z.array(
        z.object({
          id: z.number(),
          attemptId: z.number(),
          participantName: z.string(),
          type: z.string(),
          detail: z.string(),
          createdAt: z.string(),
        }),
      ),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.violations)
        .where(eq(schema.violations.quizId, args.quizId))
        .orderBy(desc(schema.violations.id))
        .limit(200);
      const attempts = await db
        .select()
        .from(schema.attempts)
        .where(eq(schema.attempts.quizId, args.quizId));
      const names = new Map(attempts.map((a) => [a.id, a.participantName]));
      return {
        violations: rows.map((v) => ({
          id: v.id,
          attemptId: v.attemptId,
          participantName: names.get(v.attemptId) ?? "Unknown",
          type: v.type,
          detail: v.detail,
          createdAt: v.createdAt.toISOString(),
        })),
      };
    },
  }),

  disqualifyAttempt: defineAction({
    description: "Manually disqualifies a participant's attempt from the organizer monitor.",
    request: z.object({ attemptId: z.number().int().positive() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const attempt = await getAttemptOrThrow(db, args.attemptId);
      await db.batch([
        db
          .update(schema.attempts)
          .set({ status: "disqualified", submittedAt: new Date() })
          .where(eq(schema.attempts.id, args.attemptId)),
        db.insert(schema.violations).values({
          attemptId: args.attemptId,
          quizId: attempt.quizId,
          type: "organizer_disqualified",
          detail: "Disqualified manually by the organizer.",
        }),
      ]);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  // ---------------- Participant flow ----------------

  findQuizByCode: defineAction({
    description: "Looks up a live competition by its access code so a participant can join it.",
    request: z.object({ code: z.string().trim().min(1).max(12) }),
    response: z.object({ quiz: quizPublic.nullable() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.quizzes);
      const quiz = rows.find(
        (q) => q.accessCode.toUpperCase() === args.code.toUpperCase() && q.status === "live",
      );
      if (!quiz) return { quiz: null };
      const [enriched] = await enrichQuizzes(db, [quiz]);
      return { quiz: enriched ?? null };
    },
  }),

  startAttempt: defineAction({
    description:
      "Starts (or resumes) a participant's attempt: verifies the access code and schedule, deals a per-participant shuffled paper, and returns questions without answers plus the server-set deadline.",
    request: z.object({
      quizId: z.number().int().positive(),
      code: z.string().trim().min(1).max(12),
      participantName: z.string().trim().min(1).max(80),
      idLabel: z.string().trim().max(60).default(""),
    }),
    response: z.object({ attempt: attemptView, resumed: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const quiz = await getQuizOrThrow(db, args.quizId);
      if (quiz.status !== "live") {
        throw new Error("This competition is not open for attempts right now.");
      }
      if (quiz.accessCode.toUpperCase() !== args.code.toUpperCase()) {
        throw new Error("That access code doesn't match this competition. Check the code and try again.");
      }
      const now = new Date();
      if (quiz.opensAt && now < quiz.opensAt) {
        throw new Error("This competition hasn't opened yet. Check the schedule and come back when it opens.");
      }
      if (quiz.closesAt && now > quiz.closesAt) {
        throw new Error("This competition has closed — the entry window is over.");
      }
      const questions = await db
        .select()
        .from(schema.questions)
        .where(eq(schema.questions.quizId, quiz.id))
        .orderBy(asc(schema.questions.sortOrder), asc(schema.questions.id));
      if (questions.length === 0) {
        throw new Error("This competition has no questions yet. Please tell the organizer.");
      }

      ctx.invalidateQueries();
      return await beginAttempt(db, quiz, questions, args.participantName, args.idLabel);
    },
  }),

  getFlagshipQuiz: defineAction({
    description: "Returns the flagship forensic-science quiz (the site's single competition) when it is live.",
    request: z.object({}),
    response: z.object({ quiz: quizPublic.nullable() }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.quizzes);
      const quiz = rows.find((q) => isFlagshipTitle(q.title) && q.status === "live");
      if (!quiz) return { quiz: null };
      const [enriched] = await enrichQuizzes(db, [quiz]);
      return { quiz: enriched ?? null };
    },
  }),

  startFlagshipAttempt: defineAction({
    description:
      "Starts (or resumes) an attempt at the flagship quiz: open entry without an access code, a fresh 30-question paper drawn at random from the bank (5 per exhibit), and the full integrity system — shuffled options, server deadline, strike log.",
    request: z.object({
      participantName: z.string().trim().min(1).max(80),
      idLabel: z.string().trim().max(60).default(""),
    }),
    response: z.object({ attempt: attemptView, resumed: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.quizzes);
      const quiz = rows.find((q) => isFlagshipTitle(q.title));
      if (!quiz || quiz.status !== "live") {
        throw new Error("SLEUTH'S isn't open right now. Please check back soon.");
      }
      const now = new Date();
      if (quiz.opensAt && now < quiz.opensAt) {
        throw new Error("The quiz hasn't opened yet. Check the schedule and come back when it opens.");
      }
      if (quiz.closesAt && now > quiz.closesAt) {
        throw new Error("The quiz has closed — the entry window is over.");
      }
      const questions = await db
        .select()
        .from(schema.questions)
        .where(eq(schema.questions.quizId, quiz.id))
        .orderBy(asc(schema.questions.sortOrder), asc(schema.questions.id));
      if (questions.length === 0) {
        throw new Error("The quiz has no questions yet. Please tell the organizer.");
      }
      ctx.invalidateQueries();
      // Dynamic paper: draw 5 per exhibit from the bank, fresh every attempt.
      const paper = drawFlagshipPaper(questions);
      return await beginAttempt(db, quiz, paper, args.participantName, args.idLabel);
    },
  }),

  seedFlagshipQuiz: defineAction({
    description:
      "Creates the flagship forensic-science quiz (live) if it doesn't exist yet and tops its question bank up to the full 120-question pool, matching by prompt so existing rows are never duplicated or overwritten. Safe to run more than once.",
    request: z.object({}),
    response: z.object({
      quizId: z.number(),
      questionCount: z.number(),
      bankCount: z.number(),
      paperCount: z.number(),
      created: z.boolean(),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.quizzes);
      let quiz = rows.find((q) => q.title === FLAGSHIP_TITLE);
      if (!quiz) {
        // Retitle the existing flagship row in place (same id, questions and
        // attempts preserved) if it still carries the quiz's original name.
        const legacy = rows.find((q) => q.title === LEGACY_FLAGSHIP_TITLE);
        if (legacy) {
          await db
            .update(schema.quizzes)
            .set({ title: FLAGSHIP_TITLE, description: FLAGSHIP_DESCRIPTION })
            .where(eq(schema.quizzes.id, legacy.id));
          quiz = { ...legacy, title: FLAGSHIP_TITLE, description: FLAGSHIP_DESCRIPTION };
        }
      }
      let created = false;
      if (!quiz) {
        const accessCode = await freshAccessCode(db);
        const [row] = await db
          .insert(schema.quizzes)
          .values({
            title: FLAGSHIP_TITLE,
            description: FLAGSHIP_DESCRIPTION,
            category: "Forensic Science",
            status: "live",
            accessCode,
            durationMinutes: 40,
            perQuestionSeconds: 0,
            negativeMarks: 0,
            maxViolations: 3,
            shuffleQuestions: true,
            shuffleOptions: true,
            opensAt: null,
            closesAt: null,
          })
          .returning();
        if (!row) throw new Error("seedFlagshipQuiz: insert returned no rows");
        quiz = row;
        created = true;
      }
      // Refresh our own description copy (never an organizer's rewrite).
      if (
        quiz.description !== FLAGSHIP_DESCRIPTION &&
        quiz.description.startsWith("SLEUTH'S — FORCE's flagship")
      ) {
        await db
          .update(schema.quizzes)
          .set({ description: FLAGSHIP_DESCRIPTION })
          .where(eq(schema.quizzes.id, quiz.id));
      }
      // Top the bank up to the full pool: match existing rows by prompt so
      // the original 30 (and any organizer edits) survive untouched, backfill
      // their exhibit topic, and insert only the questions that are missing.
      const existing = await db
        .select()
        .from(schema.questions)
        .where(eq(schema.questions.quizId, quiz.id));
      const byPrompt = new Map(existing.map((q) => [q.prompt, q]));
      let nextSort = existing.reduce((max, q) => Math.max(max, q.sortOrder), -1) + 1;
      for (const q of FLAGSHIP_QUESTIONS) {
        const row = byPrompt.get(q.prompt);
        if (row) {
          if (row.topic !== q.topic) {
            await db
              .update(schema.questions)
              .set({ topic: q.topic })
              .where(eq(schema.questions.id, row.id));
          }
          continue;
        }
        await db.insert(schema.questions).values({
          quizId: quiz.id,
          topic: q.topic,
          prompt: q.prompt,
          optionsJson: JSON.stringify(q.options),
          correctIndex: q.correctIndex,
          points: 1,
          sortOrder: nextSort++,
        });
      }
      const finalCount = (
        await db
          .select({ id: schema.questions.id })
          .from(schema.questions)
          .where(eq(schema.questions.quizId, quiz.id))
      ).length;
      ctx.invalidateQueries();
      return {
        quizId: quiz.id,
        questionCount: finalCount,
        bankCount: finalCount,
        paperCount: Math.min(PAPER_QUESTIONS, finalCount),
        created,
      };
    },
  }),

  getAttempt: defineAction({
    description: "Returns one attempt's current state: served questions while active, or the scored breakdown once finished.",
    request: z.object({ attemptId: z.number().int().positive() }),
    response: z.object({ attempt: attemptView }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const attempt = await getAttemptOrThrow(db, args.attemptId);
      const quiz = await getQuizOrThrow(db, attempt.quizId);
      return { attempt: await buildAttemptView(db, quiz, attempt) };
    },
  }),

  saveAnswer: defineAction({
    description: "Saves one answer (a served option index) on an active attempt.",
    request: z.object({
      attemptId: z.number().int().positive(),
      questionId: z.number().int().positive(),
      optionIndex: z.number().int().min(0).max(5),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const attempt = await getAttemptOrThrow(db, args.attemptId);
      if (attempt.status !== "active") return { ok: false };
      const answers = parseAnswers(attempt.answersJson);
      answers[String(args.questionId)] = args.optionIndex;
      await db
        .update(schema.attempts)
        .set({ answersJson: JSON.stringify(answers) })
        .where(eq(schema.attempts.id, args.attemptId));
      return { ok: true };
    },
  }),

  reportViolation: defineAction({
    description:
      "Logs an integrity event from the exam client (tab switch, copy attempt, fullscreen exit, …) and disqualifies the attempt when the strike limit is reached.",
    request: z.object({
      attemptId: z.number().int().positive(),
      type: z.string().trim().min(1).max(40),
      detail: z.string().trim().max(200).default(""),
    }),
    response: z.object({
      violationCount: z.number(),
      maxViolations: z.number(),
      disqualified: z.boolean(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const attempt = await getAttemptOrThrow(db, args.attemptId);
      const quiz = await getQuizOrThrow(db, attempt.quizId);
      if (attempt.status !== "active") {
        return {
          violationCount: attempt.violationCount,
          maxViolations: quiz.maxViolations,
          disqualified: attempt.status === "disqualified",
        };
      }
      const count = attempt.violationCount + 1;
      const disqualified = count >= quiz.maxViolations;
      await db.insert(schema.violations).values({
        attemptId: attempt.id,
        quizId: attempt.quizId,
        type: args.type,
        detail: args.detail,
      });
      await db
        .update(schema.attempts)
        .set({
          violationCount: count,
          ...(disqualified ? { status: "disqualified" as const, submittedAt: new Date() } : {}),
        })
        .where(eq(schema.attempts.id, attempt.id));
      ctx.invalidateQueries();
      return { violationCount: count, maxViolations: quiz.maxViolations, disqualified };
    },
  }),

  submitAttempt: defineAction({
    description: "Submits an attempt and scores it server-side against the original answer key, returning the full breakdown.",
    request: z.object({
      attemptId: z.number().int().positive(),
      answers: z.record(z.string(), z.number().int().min(0).max(5)).default({}),
    }),
    response: z.object({
      score: z.number(),
      totalPoints: z.number(),
      correctCount: z.number(),
      wrongCount: z.number(),
      skippedCount: z.number(),
      status: z.enum(["active", "submitted", "disqualified"]),
      breakdown: z.array(breakdownItem),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const attempt = await getAttemptOrThrow(db, args.attemptId);
      const quiz = await getQuizOrThrow(db, attempt.quizId);
      if (attempt.status === "disqualified") {
        const view = await buildAttemptView(db, quiz, attempt);
        return {
          score: 0,
          totalPoints: attempt.totalPoints,
          correctCount: 0,
          wrongCount: 0,
          skippedCount: view.breakdown.length,
          status: "disqualified" as const,
          breakdown: view.breakdown,
        };
      }
      // Merge client answers over anything saved progressively.
      const answers = { ...parseAnswers(attempt.answersJson), ...args.answers };
      const { score, breakdown } = await scoreAttempt(db, attempt, answers);
      await db
        .update(schema.attempts)
        .set({
          status: "submitted",
          score,
          answersJson: JSON.stringify(answers),
          submittedAt: new Date(),
        })
        .where(eq(schema.attempts.id, attempt.id));
      ctx.invalidateQueries();
      return {
        score,
        totalPoints: attempt.totalPoints,
        correctCount: breakdown.filter((b) => b.correct).length,
        wrongCount: breakdown.filter((b) => !b.correct && b.chosenIndex !== null).length,
        skippedCount: breakdown.filter((b) => b.chosenIndex === null).length,
        status: "submitted" as const,
        breakdown,
      };
    },
  }),
} satisfies ActionsModule;

// ---------------- helpers ----------------

type QuizRow = typeof schema.quizzes.$inferSelect;
type AttemptRow = typeof schema.attempts.$inferSelect;
type QuestionRow = typeof schema.questions.$inferSelect;

function parseDate(value: string | null): Date | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

function parseOptions(json: string): string[] {
  try {
    const parsed: unknown = JSON.parse(json);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function parseAnswers(json: string): Record<string, number> {
  try {
    const parsed: unknown = JSON.parse(json);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const out: Record<string, number> = {};
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof v === "number") out[k] = v;
      }
      return out;
    }
    return {};
  } catch {
    return {};
  }
}

function parseNumberArray(json: string): number[] {
  try {
    const parsed: unknown = JSON.parse(json);
    return Array.isArray(parsed) ? parsed.filter((x): x is number => typeof x === "number") : [];
  } catch {
    return [];
  }
}

function parseOptionOrders(json: string): Record<string, number[]> {
  try {
    const parsed: unknown = JSON.parse(json);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const out: Record<string, number[]> = {};
      for (const [k, v] of Object.entries(parsed)) {
        if (Array.isArray(v)) out[k] = v.filter((x): x is number => typeof x === "number");
      }
      return out;
    }
    return {};
  } catch {
    return {};
  }
}

function shuffled<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const a = arr[i];
    const b = arr[j];
    if (a !== undefined && b !== undefined) {
      arr[i] = b;
      arr[j] = a;
    }
  }
  return arr;
}

const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

async function freshAccessCode(db: Db): Promise<string> {
  const existing = await db.select({ accessCode: schema.quizzes.accessCode }).from(schema.quizzes);
  const taken = new Set(existing.map((r) => r.accessCode.toUpperCase()));
  for (let tries = 0; tries < 20; tries++) {
    let code = "";
    for (let i = 0; i < 6; i++) {
      code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)] ?? "X";
    }
    if (!taken.has(code)) return code;
  }
  return `F${Date.now().toString(36).toUpperCase().slice(-5)}`;
}

async function getQuizOrThrow(db: Db, quizId: number): Promise<QuizRow> {
  const [quiz] = await db.select().from(schema.quizzes).where(eq(schema.quizzes.id, quizId));
  if (!quiz) throw new Error("Competition not found.");
  return quiz;
}

async function getAttemptOrThrow(db: Db, attemptId: number): Promise<AttemptRow> {
  const [attempt] = await db
    .select()
    .from(schema.attempts)
    .where(eq(schema.attempts.id, attemptId));
  if (!attempt) throw new Error("Attempt not found.");
  return attempt;
}

function toQuestionAdmin(q: QuestionRow): z.infer<typeof questionAdmin> {
  return {
    id: q.id,
    quizId: q.quizId,
    topic: q.topic,
    prompt: q.prompt,
    options: parseOptions(q.optionsJson),
    correctIndex: q.correctIndex,
    points: q.points,
    sortOrder: q.sortOrder,
  };
}

async function enrichQuizzes(
  db: Db,
  rows: QuizRow[],
): Promise<z.infer<typeof quizPublic>[]> {
  const allQuestions = await db
    .select({ quizId: schema.questions.quizId, points: schema.questions.points })
    .from(schema.questions);
  const allAttempts = await db
    .select({ quizId: schema.attempts.quizId })
    .from(schema.attempts);
  return rows.map((q) => {
    const qs = allQuestions.filter((x) => x.quizId === q.id);
    // The flagship deals a fresh PAPER_QUESTIONS draw from its bank, so its
    // public counts describe one paper, not the whole pool.
    const isFlagship = isFlagshipTitle(q.title);
    const paperCount = isFlagship ? Math.min(PAPER_QUESTIONS, qs.length) : qs.length;
    const avgPoints = qs.length
      ? qs.reduce((sum, x) => sum + x.points, 0) / qs.length
      : 1;
    return {
      id: q.id,
      title: q.title,
      description: q.description,
      category: q.category,
      status: q.status,
      durationMinutes: q.durationMinutes,
      perQuestionSeconds: q.perQuestionSeconds,
      negativeMarks: q.negativeMarks,
      maxViolations: q.maxViolations,
      questionCount: paperCount,
      bankCount: qs.length,
      participantCount: allAttempts.filter((x) => x.quizId === q.id).length,
      totalPoints: isFlagship
        ? Math.round(avgPoints * paperCount)
        : qs.reduce((sum, x) => sum + x.points, 0),
      opensAt: q.opensAt?.toISOString() ?? null,
      closesAt: q.closesAt?.toISOString() ?? null,
      createdAt: q.createdAt.toISOString(),
    };
  });
}

async function scoreAttempt(
  db: Db,
  attempt: AttemptRow,
  answers: Record<string, number>,
): Promise<{ score: number; breakdown: z.infer<typeof breakdownItem>[] }> {
  const quiz = await getQuizOrThrow(db, attempt.quizId);
  const questions = await db
    .select()
    .from(schema.questions)
    .where(eq(schema.questions.quizId, attempt.quizId));
  const byId = new Map(questions.map((q) => [q.id, q]));
  const order = parseNumberArray(attempt.questionOrderJson);
  const optionOrders = parseOptionOrders(attempt.optionOrdersJson);
  let score = 0;
  const breakdown: z.infer<typeof breakdownItem>[] = [];
  for (const qid of order) {
    const q = byId.get(qid);
    if (!q) continue;
    const options = parseOptions(q.optionsJson);
    const served = answers[String(qid)];
    const servedOrder = optionOrders[String(qid)] ?? options.map((_, i) => i);
    const chosenOriginal =
      served === undefined ? null : (servedOrder[served] ?? null);
    const correct = chosenOriginal !== null && chosenOriginal === q.correctIndex;
    const awarded = correct ? q.points : chosenOriginal === null ? 0 : -quiz.negativeMarks;
    score += awarded;
    breakdown.push({
      questionId: q.id,
      prompt: q.prompt,
      options,
      chosenIndex: chosenOriginal,
      correctIndex: q.correctIndex,
      correct,
      pointsAwarded: awarded,
    });
  }
  return { score, breakdown };
}

// Draws one flagship paper from the bank: PAPER_PER_TOPIC questions at
// random from each exhibit, so every attempt faces a different mix. If a
// topic is short (organizer deletions), the paper is topped up from the
// remaining pool so it still reaches PAPER_QUESTIONS when the bank allows.
function drawFlagshipPaper(bank: QuestionRow[]): QuestionRow[] {
  const byTopic = new Map<string, QuestionRow[]>();
  for (const q of bank) {
    const key = q.topic || "General";
    const group = byTopic.get(key);
    if (group) group.push(q);
    else byTopic.set(key, [q]);
  }
  const paper: QuestionRow[] = [];
  const leftovers: QuestionRow[] = [];
  for (const group of byTopic.values()) {
    const mixed = shuffled(group);
    paper.push(...mixed.slice(0, PAPER_PER_TOPIC));
    leftovers.push(...mixed.slice(PAPER_PER_TOPIC));
  }
  if (paper.length < PAPER_QUESTIONS) {
    paper.push(...shuffled(leftovers).slice(0, PAPER_QUESTIONS - paper.length));
  }
  return shuffled(paper).slice(0, PAPER_QUESTIONS);
}

// Deals a per-participant shuffled paper for a quiz, enforcing one attempt
// per identity: an in-progress paper is resumed; a finished or disqualified
// one blocks re-entry.
async function beginAttempt(
  db: Db,
  quiz: QuizRow,
  questions: QuestionRow[],
  participantName: string,
  idLabel: string,
): Promise<{ attempt: z.infer<typeof attemptView>; resumed: boolean }> {
  const identity = (s: string) => s.trim().toLowerCase();
  const prior = await db
    .select()
    .from(schema.attempts)
    .where(eq(schema.attempts.quizId, quiz.id));
  const existing = prior.find(
    (a) =>
      identity(a.participantName) === identity(participantName) &&
      identity(a.idLabel) === identity(idLabel),
  );
  if (existing) {
    if (existing.status === "active") {
      return { attempt: await buildAttemptView(db, quiz, existing), resumed: true };
    }
    throw new Error(
      existing.status === "disqualified"
        ? "This participant was disqualified from this quiz and cannot re-enter."
        : "This participant has already submitted this quiz — one attempt per person.",
    );
  }

  const questionOrder = quiz.shuffleQuestions
    ? shuffled(questions.map((q) => q.id))
    : questions.map((q) => q.id);
  const optionOrders: Record<string, number[]> = {};
  for (const q of questions) {
    const opts = parseOptions(q.optionsJson);
    optionOrders[String(q.id)] = quiz.shuffleOptions
      ? shuffled(opts.map((_, i) => i))
      : opts.map((_, i) => i);
  }
  const totalPoints = questions.reduce((sum, q) => sum + q.points, 0);
  const [attempt] = await db
    .insert(schema.attempts)
    .values({
      quizId: quiz.id,
      participantName,
      idLabel,
      status: "active",
      totalPoints,
      questionOrderJson: JSON.stringify(questionOrder),
      optionOrdersJson: JSON.stringify(optionOrders),
      answersJson: "{}",
      violationCount: 0,
    })
    .returning();
  if (!attempt) throw new Error("beginAttempt: insert returned no rows");
  return { attempt: await buildAttemptView(db, quiz, attempt), resumed: false };
}

async function buildAttemptView(
  db: Db,
  quiz: QuizRow,
  attempt: AttemptRow,
): Promise<z.infer<typeof attemptView>> {
  const questions = await db
    .select()
    .from(schema.questions)
    .where(eq(schema.questions.quizId, attempt.quizId));
  const byId = new Map(questions.map((q) => [q.id, q]));
  const order = parseNumberArray(attempt.questionOrderJson);
  const optionOrders = parseOptionOrders(attempt.optionOrdersJson);
  const answers = parseAnswers(attempt.answersJson);
  const servedQuestions: z.infer<typeof servedQuestion>[] = [];
  for (const qid of order) {
    const q = byId.get(qid);
    if (!q) continue;
    const options = parseOptions(q.optionsJson);
    const servedOrder = optionOrders[String(qid)] ?? options.map((_, i) => i);
    servedQuestions.push({
      id: q.id,
      prompt: q.prompt,
      options: servedOrder
        .map((orig) => options[orig])
        .filter((x): x is string => typeof x === "string"),
      points: q.points,
    });
  }
  let breakdown: z.infer<typeof breakdownItem>[] = [];
  if (attempt.status !== "active") {
    breakdown = (await scoreAttempt(db, attempt, answers)).breakdown;
  }
  const endsAt = new Date(attempt.startedAt.getTime() + quiz.durationMinutes * 60_000);
  return {
    attemptId: attempt.id,
    quizId: quiz.id,
    quizTitle: quiz.title,
    participantName: attempt.participantName,
    idLabel: attempt.idLabel,
    status: attempt.status,
    score: attempt.score,
    totalPoints: attempt.totalPoints,
    violationCount: attempt.violationCount,
    maxViolations: quiz.maxViolations,
    durationMinutes: quiz.durationMinutes,
    perQuestionSeconds: quiz.perQuestionSeconds,
    startedAt: attempt.startedAt.toISOString(),
    endsAt: endsAt.toISOString(),
    serverNow: new Date().toISOString(),
    submittedAt: attempt.submittedAt?.toISOString() ?? null,
    questions: servedQuestions,
    answers,
    breakdown,
  };
}
