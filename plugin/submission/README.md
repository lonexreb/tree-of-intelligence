# Remote submission package

The portable manifests here target the anonymous, read-only server on Vercel.
They are separate from the desktop package and must not include its stdio
configuration or bundled executable.

From the repository root, run `npm run build`. Stage these two manifests at the
ZIP root, copy `plugin/tree-of-intelligence/skills/`, add the root license and
prior-work notice, and convert `plugin/tree-of-intelligence/assets/banyan.svg`
to `assets/icon.png` in the staging folder.

Before uploading, review the draft policy pages with the publisher. Deploy the
site to the intended Vercel project, attach the domain, verify the pages and
live MCP tools, then complete the dashboard's domain verification and review
requirements. A working local archive does not establish public reachability.
