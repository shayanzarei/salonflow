/**
 * createTenant() — new schema + seed defaults (db/seeds/tenant-defaults).
 */
export async function createTenant(input: {
  name: string;
  subdomain: string;
}): Promise<{ tenantId: string }> {
  void input;
  throw new Error("Provisioning not implemented");
}
