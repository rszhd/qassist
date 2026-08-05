/* The product's whole claim is that you can watch a test drive a real browser,
   so the hero performs one rather than describing it.

   What varies between the three runs is not the app under test — it's what the
   reader handed over. A goal, a workflow, or a document they already had. The
   run underneath is identical in all three, which is the point: the tool adapts
   to how the team already writes tests, and the browser work doesn't change. */

/* Scenes are wireframe *shapes*, not pages of one imagined app — a form, a
   list, a row of cards, a settings panel. Every journey routes through the same
   four, so a new case costs no new markup, and what each screen means is said
   by the step's own line in the feed. */
export type SceneName = "form" | "list" | "cards" | "panel";

/* path, scene, what the feed reports */
export type Step = readonly [string, SceneName, string];

/* Goals are typed, workflows are typed a line at a time, documentation is
   attached — so the composer's second field is a different object in each mode,
   and the demo says which one it is drawing. */
export type Mode = "goal" | "workflow" | "doc";

export type Case = {
  mode: Mode;
  /* the composer's field label, and the first flow beat */
  field: string;
  beat: string;
  url: string;
  /* An uploaded file, for the mode that reuses one. */
  doc?: { name: string; kind: string };
  /* The brief itself: one sentence for a goal, the steps for a workflow, the
     criteria read out of the file for a document. */
  lines: readonly string[];
  steps: readonly Step[];
  verdict: readonly ["pass" | "fail", string];
};

export const CASES: readonly Case[] = [
  {
    mode: "goal",
    field: "Goal",
    beat: "Describe the goal",
    url: "https://app.acme.io",
    lines: ["A new user can sign up and verify their email."],
    steps: [
      ["/signup", "form", "Opened app.acme.io — found the signup form"],
      ["/signup", "form", "Filled a fresh address and submitted"],
      ["/welcome", "panel", 'Landed on /welcome — "check your inbox"'],
      ["/inbox", "list", "Found the verification email, opened the link"],
      ["/account", "panel", "Account reads Verified"],
    ],
    verdict: ["pass", "Judge: passed"],
  },
  {
    mode: "workflow",
    field: "Workflow",
    beat: "List the steps",
    url: "https://app.acme.io/login",
    lines: ["Login", "Create a workspace", "Invite a teammate", "Verify invitation appears"],
    steps: [
      ["/login", "form", "Signed in as qa@acme.io"],
      ["/workspaces/new", "cards", 'Picked a template, created "Northwind"'],
      ["/members", "panel", "Opened Members, opened the invite dialog"],
      ["/members", "form", "Invited dana@northwind.test as an editor"],
      ["/members", "list", "Invitation row is there, marked Pending"],
    ],
    verdict: ["pass", "Judge: passed"],
  },
  {
    mode: "doc",
    field: "Test case",
    beat: "Attach the docs",
    url: "https://shop.acme.io",
    doc: { name: "QA-114-checkout.md", kind: "criteria" },
    lines: ["Given a cart of two items", "When SUMMER25 is applied", "Then the total drops by 25%"],
    steps: [
      ["/", "cards", "Read QA-114 — added the two items it names"],
      ["/cart", "list", "Cart shows 2 lines, subtotal 120.00"],
      ["/cart", "form", "Entered SUMMER25 — code accepted"],
      ["/cart", "panel", "Total updated, discount shown as −24.00"],
      ["/cart", "panel", "The case expects −30.00 — the code took 20%"],
    ],
    verdict: ["fail", "Judge: failed"],
  },
];

/* The tested app's origin, with the entry path (if any) trimmed off, so the
   screencast's URL bar can be rebuilt per step. */
export const originOf = (c: Case) => c.url.replace(/^(https?:\/\/[^/]+).*$/, "$1");
