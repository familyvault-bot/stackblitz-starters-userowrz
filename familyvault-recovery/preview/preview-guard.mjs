export function validatePreviewConfig(config) {
  const required = [
    "workerName",
    "databaseId",
    "appOrigin",
    "familyvaultEnv",
    "productionDatabaseId",
    "productionAppOrigin",
  ];
  for (const key of required) {
    if (typeof config[key] !== "string" || config[key].trim() === "") {
      throw new Error(`Preview config missing: ${key}`);
    }
  }

  if (config.familyvaultEnv !== "preview") {
    throw new Error("Preview environment marker is missing or invalid");
  }
  if (config.workerName === "hunter-mccabe-family-tree") {
    throw new Error("Production Worker name is not allowed in preview");
  }
  if (config.databaseId === config.productionDatabaseId) {
    throw new Error("Production D1 identifier is not allowed in preview");
  }
  if (
    /placeholder/i.test(config.databaseId) ||
    /must_be/i.test(config.databaseId)
  ) {
    throw new Error("Preview D1 identifier is missing or unresolved");
  }
  if (config.appOrigin === config.productionAppOrigin) {
    throw new Error("Production APP_ORIGIN is not allowed in preview");
  }
  if (config.appOrigin === "https://familyvault-preview.invalid") {
    return true;
  }
  if (!/^https:\/\/[a-z0-9.-]+\.invalid$/.test(config.appOrigin)) {
    throw new Error("Preview APP_ORIGIN must be a synthetic .invalid HTTPS origin");
  }
  return true;
}
