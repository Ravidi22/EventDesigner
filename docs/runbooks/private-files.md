# Moving signatures to a private bucket (EVE-55)

For Ravid. Until these steps are done, a signature's link in the app expires, but the file itself is still in the public photo bucket: anyone who already holds its old address can open it. About half an hour, no downtime, no database change.

Do it after the PR is merged AND deployed. The order matters: the public copies go last.

## 1. Create the bucket (Cloudflare → R2)

- Create a bucket, for example `eve-private`, in the **same account and the same location/jurisdiction** as the photo bucket (its Settings page says which; `R2_JURISDICTION` is shared).
- Settings → Public access: leave **both** off. No custom domain, no `r2.dev` address. That is the whole point.
- Settings → CORS policy: copy the policy of the photo bucket as it is. Without it, uploading a new signature fails.

## 2. Let the app's token reach it

R2 → Manage API tokens → the token the app uses. If it is limited to specific buckets, add `eve-private` with **Object Read & Write**. If the token cannot be edited, make a new one covering both buckets and replace `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY` in step 3.

## 3. Set the variable

Add `R2_PRIVATE_BUCKET=eve-private` (the name only) to the app's Production environment.

**Every other environment that uses the same photo bucket needs it too** (Preview, `.env.local`), or it will lose the signatures in step 6. Compare `R2_BUCKET` in each: a different bucket needs nothing.

Redeploy, so the running app has it.

## 4. Check the app before moving anything

- `/settings` → the business details: the signature shows. It is read from the public bucket, because nothing has moved.
- Upload a signature again (the same picture is fine). It saves and shows. In Cloudflare, `eve-private` now holds `<id>/signature/<file>`.

If the upload fails: CORS (step 1) or the token (step 2). To go back, remove the variable and redeploy; then upload that one signature again.

## 5. Copy the rest

In Git Bash, in the main checkout, on the merged master. `<env file>` is a file holding production's six R2 variables: the five you have, plus the new one. Do not commit it, and delete it at the end.

```
npm run files:private -- --env <env file>
npm run files:private -- --env <env file> --apply
```

Read the first line of each: it must say `from <photo bucket> to eve-private`. The first command only counts. The second must end with `failed: 0`. If it does not, stop: nothing has been deleted, and it is safe to run again.

## 6. Delete the public copies

First look at a quote with a signature in the app: it shows. Then:

```
npm run files:private -- --env <env file> --apply --delete-public
```

Then **purge the cache**, if the photo bucket is on a custom domain: Cloudflare → the domain → Caching → Purge Everything. A copy on the edge outlives the deleted file. An `r2.dev` address has no cache.

Prove it: take a key the bucket showed in step 4 or 5 and open `<public address>/<key>` in a private window. It must be a 404. Then open a quote and a billing document with a signature: both show it.

**There is no way back from here by removing the variable**: the files are only in `eve-private`. An Instant Rollback to a version from before this PR shows documents without a signature until you roll forward.

## 7. The nightly backup

`.github/workflows/backup.yml` copies only the photo bucket. Once the `BACKUP_` secrets exist, the private bucket needs its own line, or signatures are in no backup. Beside the existing `aws s3 sync "s3://${MEDIA_BUCKET}" …`:

```
aws s3 sync "s3://${PRIVATE_BUCKET}" "s3://${R2_BUCKET}/media" --metadata-directive COPY --endpoint-url "$ENDPOINT" --only-show-errors >>"$RUNNER_TEMP/failed/photos.log"
```

with `PRIVATE_BUCKET` in that step's `env`, from a repository secret (a variable is printed unmasked), and the backup token allowed to read `eve-private`. Put it after the existing line, in the same step: that step's `AWS_CONFIG_FILE` makes each copy one request, which R2 needs. The keys never clash, so the same `media/` folder serves a restore.
