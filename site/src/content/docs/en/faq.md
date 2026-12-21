---
title: FAQ
description: Questions about running and settings; install, uninstall and rollback live on the Install page.
---

Install failures, a missing tab, and uninstall/rollback are all in the failure table on the [Install](/dsh-jailbreak-workflow/en/start/install/) page — this page keeps the rest.

## The canvas breaks or the tab disappears after upgrading

Most likely the version no longer matches the host (the plugin supports DSH 0.2.x only). Check what is installed with `dsh plugin --profile "$env:DSH_PROFILE" list`, then roll back using the [Install](/dsh-jailbreak-workflow/en/start/install/) page.

## The workflow is big and the model cannot read it

In **Workflow hub** → **Settings** → **Model**, raise the **Model read limit**; see [Plugin settings](/dsh-jailbreak-workflow/en/settings/plugin/).

## I cannot see run progress on the canvas

Turn on **Record run state**; it takes effect from the next run. See [Workflow settings](/dsh-jailbreak-workflow/en/settings/workflow/).

## My workflows disappeared after changing the data folder

Data is not migrated automatically. Change the **Data folder** back to the original path and restart DSH.

## The step limit is exceeded and the workflow cannot run

The default limit is 2,500 nodes. Split the workflow, or raise **Max steps per workflow** in [Plugin settings](/dsh-jailbreak-workflow/en/settings/plugin/).

## A run stopped half way

Read the last turn's output and the run-state record: decide whether the model was interrupted or a check failed; with `iteration_state.md` present, use its round cap to choose between retrying and converging.

## A changed plugin setting did not take effect

Settings marked **After restart** (**Data folder**, **Guides for the model**) need a DSH restart.

## The loop repeats forever and never ends

No conditional line leads out of the loop. Draw a line with a condition from a step in the loop to a step outside it as the exit; put a limit on the rounds in the prompt or a custom condition. See [Loops and parallel steps](/dsh-jailbreak-workflow/en/editing/loops/).

## Lines with Pass or Fail do not go where expected

These two conditions need the upstream step to give a verdict at the end of its reply. The built-in **Review** step already does; for your own steps, say so in the prompt. See [Connections](/dsh-jailbreak-workflow/en/editing/steps/#connections).

## A display card says "Too large to show on the canvas"

The file is over the display limit. Double-click the card to open the viewer, or open it with another program, or have the step produce a leaner version. See [Canvas display](/dsh-jailbreak-workflow/en/display/overview/).

## A part of the workflow view turned into a notice card

That view hit a rendering error; the rest of the page keeps working. Your graphs and data are safe on disk. Click **Retry** on the notice card, or switch to another tab and back.

## A field disappeared after hand-editing the workflow JSON

Keys that are misspelled or otherwise unrecognized are dropped and disappear once saved. The **Checks** panel lists them under **Warnings**; fix the name and save again.

## Export says the current content has not been saved as a version

Export includes saved versions only. Save a version under **Versions** in the top bar first; see [Versions](/dsh-jailbreak-workflow/en/manage/versions/).

## After merging into an existing workflow, my current content was replaced

Merging replaces the content with the version from the package and does not save the existing content automatically. Save a version before importing; see [Import, export and skills](/dsh-jailbreak-workflow/en/manage/import-export/).
