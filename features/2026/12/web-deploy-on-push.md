# Deploy production from the push to main

## Problem

Since early December 2026 GitHub blocks the `pull_request_target` event on
public repositories unless an Actions policy allows it. `web.yml` deployed
production only from `pull_request_target: closed` on a merged pull
request, so every such run failed at startup and production stopped
updating. The `push` run on `main` skipped the production deploy and,
having no pull request, ran the preview deploy instead.

## Plan

Drop `pull_request_target`. The push to `main` that a merge makes builds
what was merged, so it deploys production. Previews deploy only on
`pull_request`. A push to `main` can only come from a maintainer, so the
Netlify secrets no longer reach a run tied to someone else's pull request.

## Implementation Progress

### Session #1

- Removed the `pull_request_target` trigger from `web.yml`.
- Deploy Preview runs on `pull_request`, Deploy Production on a push to
  `main`.
