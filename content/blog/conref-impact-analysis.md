---
title: "Conref Impact Analysis Before the Change"
slug: "conref-impact-analysis"
category: "DITA"
status: "published"
published: "2026-12-07"
description: "Trace a shared DITA paragraph through direct reuse, indirect reuse, and published baselines before editing it."
---

# Conref Impact Analysis Before the Change

A product update changes a status light from green to blue. The color is described in one shared DITA paragraph. Changing one word is easy. The harder question is which publications will pick up that word, and which should stay as they are. Answer that before you change the source, not after someone finds the wrong instruction in a guide.

## Start with the fragment, not the file

Suppose `reuse.dita` contains a topic with `id="reuse"` and this paragraph:

```xml
<p id="ready">
  The status light turns green
  when setup is complete.
</p>
```

The installation guide includes `setup.dita`, which pulls that paragraph directly:

```xml
<p conref="reuse.dita#reuse/ready"/>
```

A [DITA `conref`](https://dita-lang.org/1.3/dita/langref/attributes/theconrefattribute) pulls content from another element. Here, `#reuse/ready` identifies the topic and paragraph. A list of references to `reuse.dita` is a useful starting point, but it can overstate the impact. A quick-start topic might reuse a different paragraph in the same file and never display the status-light instruction.

## Follow references through to publications

Now suppose `check.dita` uses the same paragraph and gives the referencing element its own ID. The service guide does not include `check.dita` as a chapter. Instead, its `service.dita` topic pulls that element.

In `check.dita`, inside the topic whose ID is `check`:

```xml
<p id="status"
   conref="reuse.dita#reuse/ready"/>
```

In `service.dita`, which the service guide includes:

```xml
<p conref="check.dita#check/status"/>
```

A direct search for `reuse.dita#reuse/ready` finds `setup.dita` and `check.dita`. It misses `service.dita`, which reaches the same wording through `check.dita`. Trace backward from the target fragment through each referring element, then find the root maps that include the affected topics. Record the chain for each publication so a reviewer can see why it is on the list.

If a reference uses [DITA `conkeyref`](https://dita-lang.org/1.3/dita/langref/attributes/theconkeyrefattribute) instead, check where its key points in each root map before counting it. A shared topic can pull different fragments in different guides. The [two-map key-resolution example](map-context-key-resolution.md) shows why the map belongs in the evidence.

## Separate current work from what shipped

An older release pinned to an immutable baseline still points to its original revisions. Editing the current paragraph does not rewrite an already delivered PDF, or change the content revisions retained in that baseline. If the old product still has a green light, its guide should keep saying green. For the upcoming release, verify that the revised fragment is included in the new baseline and that the right maps and profiles use it.

Record the affected root map, topic and element IDs, reference path, and revision or baseline for each finding. Also note any relevant filter or locale. A translation or a filtered publication is a separate check when its content, references, or processing inputs differ; do not infer its impact from the source-language result alone.

## Check your prediction against output

Use a representative sample or a disposable copy. Publish the installation and service guides from the original baseline. Change only `green` to `blue` in the shared paragraph, check it in, and publish both from a new baseline with the same root maps and output settings. Inspect the setup and service topics in the output: both should show `blue` in the new builds. The quick-start paragraph that pulls a different element should stay unchanged. Compare those results with the impact list you made before the edit.

If the tool says it cannot resolve a reference or does not trace indirect reuse, record that as a gap rather than treating the affected set as complete. If you find a publication the list missed, the example has done its job: you now know which cases need manual review.

## What to verify in ForgeDITA

ForgeDITA's [public conformance information](../../conformance.html) points to specific evidence for extracting DITA content-reference relationships. That is a starting point for evaluation, not a guarantee that every dependency chain, map context, filter, or translation will be reported by a particular view. Bring a real reuse case and compare what the system reports with the publications you can independently verify.
