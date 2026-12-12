import type { CustomerDataReview } from "../../cms/types";

export const decisions = { keep: "Keep under policy", followUp: "Needs follow-up" };
export type Decision = keyof typeof decisions;
export type ReviewChoices = Partial<Record<"profile" | "submissions", Decision>>;

export function canConfirm(review: CustomerDataReview, choices: ReviewChoices) {
  return Boolean(choices.profile && (!review.submissions?.length || choices.submissions));
}

/** Server projections have stable ID order and include the revision of every record. */
export function reconcileReview(before: CustomerDataReview, after: CustomerDataReview, choices: ReviewChoices) {
  const account = before.customerId !== after.customerId || before.email !== after.email || before.disabledAccountId !== after.disabledAccountId;
  const profile = account || JSON.stringify(before.profile) !== JSON.stringify(after.profile);
  const submissions = account || JSON.stringify(before.submissions) !== JSON.stringify(after.submissions);
  const orders = JSON.stringify(before.orders) !== JSON.stringify(after.orders);
  return {
    changed: account ? "Sign-in" : [profile && "Customer profile", submissions && "Form submissions", orders && "Orders"].filter(Boolean).join(" · "),
    choices: { profile: profile ? undefined : choices.profile, submissions: submissions ? undefined : choices.submissions }
  };
}

const decision = (choice?: Decision) => choice ? decisions[choice] : "Undecided · needs follow-up";
const unavailable = "Unavailable · needs follow-up";

export function reviewSummary(review: CustomerDataReview, choices: ReviewChoices) {
  const { submissions, orders } = review;
  const outstanding = !canConfirm(review, choices) || choices.profile === "followUp" || submissions === null || orders === null
    || Boolean(submissions.length && choices.submissions === "followUp");
  return {
    title: outstanding ? "Reviewed · follow-up needed" : "Review confirmed",
    rows: [
      ["Sign-in", review.disabledAccountId ? "Disabled" : "No login on file"],
      ["Customer profile", decision(choices.profile)],
      ["Form submissions", submissions === null ? unavailable : submissions.length ? `${submissions.length} email ${submissions.length === 1 ? "match" : "matches"} · ${decision(choices.submissions)}` : "No email matches"],
      ["Orders", orders === null ? unavailable : `${orders.length} linked · separate financial policy`]
    ]
  };
}

/** A reference for staff, without copying the customer's contact fields or answers. */
export function reviewNote(review: CustomerDataReview, choices: ReviewChoices, site: string, checked: string) {
  const { title, rows } = reviewSummary(review, choices);
  return [
    `${title} · ${checked}`,
    `${site} · Customer ${review.customerId}`,
    ...rows.map(([label, value]) => `${label} — ${value}`),
    "This review changed no records. Any removal requires separate action."
  ].join("\n");
}
