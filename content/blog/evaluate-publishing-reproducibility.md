---
title: "How to Evaluate CCMS Publishing Reproducibility"
slug: "evaluate-publishing-reproducibility"
category: "Evaluation"
status: "published"
published: "2026-12-05"
description: "A practical test for rebuilding a DITA publication, comparing build evidence and output, and tracing one deliberate change."
---

# How to Evaluate CCMS Publishing Reproducibility

Six months after a release, someone asks you to rebuild the installation guide exactly as it shipped. You still have the DITA files. Do you also have the decision about which topics went into that edition, the filter that excluded a product variant, and the version of the PDF plugin that laid it out? A useful CCMS evaluation answers those questions with a rebuild, not a version label.

## 1. Choose one publication and define a match

Use a representative DITA guide in an isolated evaluation environment. Bring the source map, a reused topic, an image, and a condition that affects which content appears. Pick one output format, such as PDF, and write down what you expect to see. For example, the installation diagram must appear, internal service instructions must not, and the link from the setup checklist to the safety notice must work.

Agree on the comparison before you run the test. Some releases require byte-for-byte identity. Others permit specific differences, such as a PDF creation timestamp, provided the pages and links match. Write down any permitted differences in advance. Do not widen the rule after seeing the result.

## 2. Record the exact build inputs

Create or select a baseline that pins the exact checked-in revisions, including the map, referenced topics, and assets. Record the baseline ID, the revision-set hash if the system provides one, and the root map path. A folder named "Release 3" or a branch pointing at today's content is not the same as a recorded set of revisions.

Record the version or digest of the toolchain and any relevant components it does not contain, such as a separately installed plugin, catalog, font, or renderer. Also capture the publish profile, the selected DITAVAL or other filtering inputs, and any environment settings that could change the output. A profile name such as "Production PDF" is not enough if its settings can change without leaving a record.

## 3. Rebuild and compare

Run two fresh jobs against those same inputs, not two downloads of one job. Retain the job IDs, build manifests, and the output from each. A manifest should tell you what the job actually used, not just what the submission form requested. If a second evaluator cannot find the same inputs from the recorded evidence, note what was missing or required vendor help.

Compare the inputs recorded for the two jobs first. Then compare the outputs. For a PDF, compute a SHA-256 hash of each original file. If the hashes match, the files are byte-identical; still open the output and check it against the expected content. If the hashes differ, preserve both originals and identify the difference. When your agreed rule permits differing timestamps, compare page text, page count, rendered pages, and link targets as appropriate. A matching input fingerprint does not prove matching output, and an unexplained output difference is not a pass.

## 4. Change one input and run again

Change one sentence in a topic that appears in the output, check it in, and create a new baseline. Keep the root map, profile, filters, and toolchain unchanged. Run a third job. The new manifest should identify the changed revision, and the output should show the intended sentence change. If the product exposes an input fingerprint that covers the revision set, check that it changes for the new baseline. Confirm that the original baseline still identifies the old revision. A different job ID alone tells you nothing about which input changed.

## Read the result as an operator

Record two conclusions: whether you could retrieve and verify the exact inputs, and whether the output met the comparison rule. A correct-looking PDF is not enough if no one can say how it was produced. Conversely, a well-documented input set does not excuse an unexplained output difference. For a stronger proof of concept, ask a second evaluator to rebuild from the recorded inputs without relying on the person who ran the first test.

ForgeDITA is in active beta. Its [public conformance information](../../conformance.html) describes tested behaviors such as baseline immutability and build-input fingerprinting. Those are evidence for specific behaviors, not a promise of byte-identical output for every corpus, format, or environment. Use the [product status](../../status.html) and the results from your own publication to judge what has been demonstrated.
