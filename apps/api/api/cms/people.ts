import { ok, withApi } from "../_lib/http";
import { requireAuth } from "../_lib/auth";
import { listPeople } from "../_lib/people/service";

/** GET /api/cms/people -> SitePerson[] (the site's accounts, newest first) */
export default withApi(["GET"], async (request, response) => {
  requireAuth(request);
  ok(response, await listPeople());
}, "required");
