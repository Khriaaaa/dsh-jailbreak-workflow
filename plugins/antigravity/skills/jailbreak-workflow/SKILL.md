---
name: jailbreak-workflow
description: Create, inspect, import and run visual workflows in the local workspace.
---

# Visual workflows

- Open the product canvas with `workflow_canvas`. Pass `workflow` when the name is known. The side pane preview is available through `workflow_studio`.
- Use `jailbreak_workflow` to list, edit and validate graphs. Use `compile` with `full: true` for a read-only preview.
- When the user requests execution, compile without the preview flag. A fully bound workflow runs directly through the configured models. Query `workflow_trace` with the returned instance ID and avoid duplicating those calls. A workflow with no bindings returns a plan for the host to follow.
- The library starts empty. Import local packs with `workflow_import_pack` or create a workflow. Export versions with `workflow_export_skill`.
- `workflow_check_updates` checks the plugin version and any configured workflow catalog.
