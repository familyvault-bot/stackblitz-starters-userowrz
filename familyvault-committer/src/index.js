// familyvault-committer
// Writes the seven allow-listed project files into the Artifacts repository
// `default/familyvault`. Preview branches only, after a single guarded
// bootstrap of main. No D1, no KV, no R2, no queues, no service bindings,
// and no relationship of any kind to the production Worker.
//
// This file only wires real dependencies into the injectable handler. All
// routing logic lives in src/handler.js, which imports nothing that needs
// node_modules and is therefore directly testable.

import { createHandler } from "./handler.js";
import { verifyAccessJwt } from "./auth.js";
import { ALLOWED_PATHS } from "./validate.js";
import {
  REPO_NAME,
  commitFiles,
  bootstrapRepo,
  repoState,
  readFileAt,
} from "./commit.js";

const handler = createHandler({
  verifyAccessJwt,
  repoState,
  readFileAt,
  commitFiles,
  bootstrapRepo,
});

export default handler;

export { ALLOWED_PATHS, REPO_NAME };
