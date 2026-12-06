# Publish

## Preview first

1. Build from a **clean checkout of the branch** (not your working folder with stray files), so what you deploy is what is committed.
2. Deploy to a **preview** (a separate project or a preview URL). Open it in a real browser: landing, one deep page, the main
   flow, the console. Run the smoke script against it.
3. Show the owner the preview link. Wait for their word before moving the real address.

## Production

1. Deploy from a clean checkout of the merged default branch.
2. Read the URL the tool reports and confirm the **alias** (the real address) now points at it.
3. Run the browser smoke against the live address, and fetch a page or two to confirm the new text is there and the old
   text is gone.
4. Check headers (`curl -I`): the security headers you intended are present.
5. Check from a phone-sized viewport and with a fresh browser profile (no cache).

## Static hosting notes

- Output directory, no build command, a redirect from `/` to the landing page, and the headers go in the host's config file.
- Hash routes avoid needing rewrites for an app. File-per-page avoids them for docs.
- A duplicate preview project can stay up; tell the owner so they can delete it.
- Connect the host to the repository so merges redeploy by themselves, if the owner wants that. Until then deploys are manual.

## Credentials

A deploy token is passed through the environment for the one command, never written to a file or the repo. Tell the owner to
revoke it afterwards.

## After publishing

Record the URL, the commit and the date. Update the docs and README links. If something already shipped was replaced, say
where the previous version is (tag, previous deployment) so it can be restored.
