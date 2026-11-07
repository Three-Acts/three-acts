# Studio composer browser review

`studio-cedar-house.js` runs the case-study composer workflow in a real browser against a local CMS preview and API. It creates uniquely named copies of the seeded Cedar House and Open Table records, queues and publishes only its Cedar House copy through the collection-scoped local API, and deletes both copies in `finally`.

The workflow blocks and counts `/api/deploy` requests. It does not deploy or contact a hosted site. The uploaded portrait is stored under the isolated local API store and its path is reported in the log; the API has no asset-delete route.

Run from the repository root with the local API and preview already started:

```sh
CMS_BROWSER_SUITE_DIR=docs/reviews/composer-integration/browser \
CMS_URL=http://127.0.0.1:5246 \
API_URL=http://localhost:5235 \
CMS_AUDIT_OUT="$PWD/output/playwright/composer-integration" \
npm run test:browser -- studio-cedar-house
```

The script returns explicit `PASS` and `FAIL` lines, which the browser runner uses as its exit status. Keep each run's output in a separate log so earlier failures remain visible.
