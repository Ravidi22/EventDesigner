# Private files (EVE-55): a signature's link expires

2026-12-28. Every upload is readable forever by anyone holding its URL: `GET /api/files/<key>` asks nothing, and the R2 bucket is served on a public address. That is right for a catalog photo and wrong for a signature.

**Done when** a private file's URL stops working after its expiry, and cannot be guessed or passed on forever.

## What the kinds hold (read from the code)

| Kind | Written by | Read by | Verdict |
| --- | --- | --- | --- |
| `signature` | the letterhead's signature: /settings and the quote's studio details → `saveLetterheadImage` → `studio_settings.signature_url` | `fetchSettings` only → the quote (`quote-document.tsx`; also the meeting's last stage), billing documents (`document-page.tsx`), the two editors. By key: `fileStillNamed`, the erase's issuer snapshot, `retained-documents`, the account export | **Private** |
| `logo` | letterhead, legal entity, venue | documents, the marketplace, the venue switcher, frozen issuers | Public: it is the business's face to strangers |
| `product` | catalog, prints, AI photos, marketplace copies | everywhere, clients' sketches and 3D links included | Public |
| `dish` | menus | menus | Public (a catalog photo) |
| `underlay` | /halls, a hall's plan scan | /halls, the plan (every business may open every venue) | Public today; not a client's |
| `gallery` | /gallery | presentations, /present, the quote's photos | **Question**: a studio's portfolio, but the pictures are of clients' events |
| `sketch` | the studio, a saved sketch's card (`sketch_templates.photo_url`, "a photograph of the real event") | the studio's list, the meeting's opening-sketch stage, shown to OTHER clients | **Question**: same |

Two findings that shape the work:

- **No client can upload anything today.** `requestUpload` and the PUT route need a session with an organisation, and a client has none. So there is no "client photo" kind yet; EVE-212 brings the first. What this round owes it is a mechanism where a kind becomes private by being on one list.
- `gallery` and `sketch` are ambiguous, so they stay as they are. Making one private is the list plus its read path; the table says which reads.

## Decisions

1. **The row keeps a stable reference; the link is minted on read.** For a private kind the driver's `publicUrl` is `/api/files/<key>`: no host, no expiry. Rows that hold the old `https://<public base>/<key>` keep working, because the key is what is read out of them. No migration, no data rewrite.
2. **The link** is `/api/files/<key>?e=<unix seconds>&s=<HMAC-SHA256>`, signed over the key and the expiry with a key derived from `BETTER_AUTH_SECRET` (no new variable to forget). The organisation and the kind are part of the key, so neither can be swapped. `fileUrlFor(url, organizationId)` mints it and answers null for another business's private file.
3. **It lives 30–60 minutes.** The expiry is rounded to half-hours, so one page's reads give one URL and the browser's cache still works; the response's `max-age` is the time left, `private`.
4. **The route also serves a signed-in member of the owning business, link or no link.** That is the tenant check itself, and it is what keeps a page open since the morning printing its signature, and the PDF builder (which fetches every image again) and the account export (which fetches by key) working. To anybody else an expired link is a 404. Consequence: "expired" is proved from a browser that is not signed in to that business.
5. **Our route proxies the bytes, for both drivers**, rather than redirecting to a presigned R2 URL. The PDF builder needs same-origin bytes, the local driver enforces the same rule, and nothing depends on the host. A signature is a few KB. ponytail: a kind with many large photos may want a 302 to a presigned GET instead.
6. **A link that comes back is stored without its signature.** `issuedFileUrl` takes off exactly the query we mint. So an uploader shows the link it was handed and saves the same string, and an expiring URL can never reach a row.

## The public bucket

Signing protects nothing while the same object is at `https://<public base>/<key>`. R2 has no per-object ACL: a bucket is public or it is not. So:

- a second bucket, with no public address, named by one optional variable, `R2_PRIVATE_BUCKET` (same account, token and jurisdiction);
- with it set, private kinds upload there, and are read from there first and from the public bucket second (an object not moved yet); deletes, the erase, the export and the storage figure cover both;
- without it, private kinds stay in the public bucket and everything works as before. The app no longer hands out the public address, but an old one still opens;
- `npm run files:private` copies the private kinds across, compares the bytes, and only with `--delete-public` removes the public copies.

So **"done when" holds in production only after Ravid's steps** (docs/runbooks/private-files.md).

## Every consumer

| Consumer | What happens |
| --- | --- |
| Quote, billing document, meeting | `fetchSettings` mints; `<img>` is same-origin |
| Browser-built PDF | `sameOriginUrl` keeps a link on our route as it is |
| Print of a long-open page | the image is already decoded; a re-fetch passes on the session |
| Share and client pages, emails, marketplace | none reads a signature |
| next/image | not used for uploads |
| Account export | fetches by key with the owner's session, closed business included |
| Copy, retained documents | read through `driver.read`, not a public address |
| Rebase | rows on the old base still rewrite; new private rows name no base |
| Release, erase | by key; the driver deletes in both buckets |
| Backup | the nightly job copies only the photo bucket: the private one must be added (workflow not touched here) |
