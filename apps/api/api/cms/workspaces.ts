import { authenticate } from "../_lib/auth/sessions";
import { ApiError, ok, withApi } from "../_lib/http";
import { editorWorkspaces } from "../_lib/workspaces";

export default withApi(["GET"], (request, response) => {
  response.setHeader("Cache-Control", "no-store");
  const user = authenticate(request);
  if (user?.scope !== "cms") throw new ApiError(401, "unauthorized", "Sign in required.");
  ok(response, editorWorkspaces(user.email));
});
