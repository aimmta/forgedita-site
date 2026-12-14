---
title: "Why Documentation Teams Build Spreadsheet Ecosystems"
slug: "documentation-spreadsheet-ecosystems"
category: "Operations"
status: "published"
published: "2026-12-14"
description: "Follow one release tracker to see why approval, build, and delivery records need to identify what actually shipped."
---

# Why Documentation Teams Build Spreadsheet Ecosystems

The release tracker has one row for the installation guide. The approval cell is green. The publishing cell says "Done." Then someone asks: Which revision was approved, and did that exact revision ship? Both cells can be accurate without answering the question.

## What the green cells leave out

Take a fictional release. On Tuesday, a reviewer approves a baseline that includes revision 18 of the setup topic. A baseline is a fixed set of content revisions. On Wednesday, a writer checks in a late correction as revision 19. A publishing operator builds the guide from a newer baseline and marks the tracker "Done."

The tracker is doing something useful: it gives the release team one place to see progress. But "Approved" describes the earlier baseline, and "Done" describes a later build. Neither cell tells you whether revision 19 was reviewed or whether that build was the one delivered to customers. To find out, someone has to open the approval, inspect the job, and check the delivery record.

## Follow the evidence for one release

Start with the file customers actually received. Work backward through these three records. The labels may differ in your tools; the relationships are what matter.

1. **Delivery:** Which PDF was posted or sent, where, and when? Look for a record that identifies the delivered artifact. A matching checksum can confirm that it is the original build output when the file was delivered without modification. A successful job alone does not prove the file was delivered.
2. **Build:** Which job produced that artifact? Check the baseline, root map, and output profile in the job record or build manifest. Confirm that the baseline contains revision 18 or 19 of the setup topic. A label like "December release" is not a revision identifier.
3. **Approval:** What did the reviewer actually approve? Follow the decision to the exact baseline or revision set under review. If your process also requires approval of the rendered PDF, check that approval against the artifact that was delivered.

In this example, the build used revision 19 while the recorded approval covers revision 18. That tells the release owner what to investigate: whether the later revision has a separate approval, and which artifact actually reached customers. It does not tell them to edit the spreadsheet until the cells agree.

## Keep the release view without duplicating the records

A spreadsheet is a reasonable place to compare schedules, estimate work, or coordinate across teams. The trouble starts when it is the only place that says which revision was approved or which file shipped. A second tracker with the same columns only gives people another place to reconcile those facts.

Keep the release view if the team needs it. Where the systems allow it, link the row to the approval decision, publishing job, and delivery record instead of typing those facts again. The workflow system should own the approval; the publishing system should record what it built; the distribution system should record what it delivered. Those can be different systems. They need a reliable way to identify the same release and its artifacts.

## Use the tracker in your next CCMS evaluation

Bring one anonymized row from a real release tracker. Ask a colleague who did not run the release to answer the approval-and-delivery question from the available records. Note where they had to ask someone, look through email, or infer a match from filenames. That is the work the spreadsheet has been hiding.

If you are evaluating ForgeDITA, use the same exercise. Inspect the records available in the candidate you are testing, and identify which approval or delivery evidence still lives in another system. See the [beta product status](../../status.html) for scope, and [How to Evaluate CCMS Publishing Reproducibility](evaluate-publishing-reproducibility.md) to test whether you can rebuild from the inputs the job recorded.

The goal is not to get rid of the spreadsheet. It is to make sure the team can explain what shipped without relying on the person who last turned a cell green.
