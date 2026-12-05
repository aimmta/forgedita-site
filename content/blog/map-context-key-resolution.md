---
title: "Map Context Is Not Optional for Correct Key Resolution"
slug: "map-context-key-resolution"
category: "DITA"
status: "published"
published: "2026-12-05"
description: "Use one shared DITA topic and two maps to test whether each publication resolves the same key to the right target."
---

# Map Context Is Not Optional for Correct Key Resolution

The same setup topic appears in two installation guides. In the standard guide, its Help link should open the customer support page. In the field guide, that same link should open the field service page. No one should have to maintain two copies of the setup topic just to change the destination. This is what DITA keys are for, and it is a useful test of how a CCMS handles map context.

## One topic, two maps

Create three topics in the same directory: `setup.dita`, `standard-help.dita`, and `field-help.dita`. Give the two Help topics visibly different titles and body text, so you can tell which one opened. In the body of `setup.dita`, add the following paragraph:

```xml
<p>For assistance, see
  <xref keyref="help">Help</xref>.
</p>
```

The `xref` has a `keyref` but no `href`. It asks for the resource named `help` without choosing a file. The [DITA 1.3 reference for `xref`](https://dita-lang.org/1.3/dita/langref/base/xref) describes how a key-based link can point to different topics under different top-level maps.

Create `standard.ditamap` in the same directory. It includes the shared setup topic and assigns `help` to the standard Help topic:

```xml
<map>
  <title>Standard Installation</title>
  <topicref href="setup.dita"/>
  <topicref keys="help"
    href="standard-help.dita"/>
</map>
```

Create `field.ditamap`. It includes the same setup topic but binds `help` to a different file:

```xml
<map>
  <title>Field Installation</title>
  <topicref href="setup.dita"/>
  <topicref keys="help"
    href="field-help.dita"/>
</map>
```

These maps use `topicref` for the keyed Help topics so each guide includes its destination as well as the link. No explicit `keyscope` is needed for this example: each map is processed separately as the root of its own publication.

## Check the target, not just the link text

Select `standard.ditamap` as the root in the system you are evaluating. Inspect the `help` relationship for `setup.dita` in that context. The expected target is `standard-help.dita`. Then select `field.ditamap` and inspect the same reference. The expected target is `field-help.dita`. Do not edit `setup.dita` between checks. Record the root map, the shared topic's revision, and the target reported for each.

Publish each root map from the same pinned content revisions with the same toolchain and HTML profile. Open the setup page in each output and follow its Help link. Both labels say “Help,” so the label alone proves nothing. The standard guide must open the standard Help topic, and the field guide must open the field Help topic. Read the destination's title or body to confirm the result. Where the editor, validation view, or reference browser exposes a resolved target, compare it with the actual output. Record any surface that does not expose the target instead of assuming it agrees.

## Remove one binding to test the boundary

In a disposable copy, remove `keys="help"` from the field map's Help topic reference but leave the topic reference itself in place. Keep the shared setup topic and the standard map unchanged. Recompute or refresh the field context as required, then run the checks again on the new revision set.

The field map now has no definition for `help`. Inspect how the system reports that absence and how the next field output handles the link. It must not silently reuse a cached field target or borrow the binding from the standard map. The standard map should still resolve its own link. Keep both observations: one tells you what happens when a definition is missing, and the other checks that a change in one map did not affect another.

## What this tells you about the CCMS

A repository can store valid XML and still give an author a misleading answer about a link. The useful evidence is a target you can trace to a particular map and revision, plus an output that agrees. If your own publications rely on nested key scopes, filtering, or indirect reuse, test those configurations separately. This example deliberately has no competing definitions within a map.

ForgeDITA is in active beta. Its [public conformance information](../../conformance.html) points to evidence for specific map-context and key-resolution behaviors. Treat this example as an evaluation you can run, not as a claim that every editor workflow, specialization, or key precedence combination is covered. For the architectural background, see [The CCMS Dependency Graph](../../blog/ccms-dependency-graph.html).
