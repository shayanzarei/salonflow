import { TenantsFilters } from "@/components/admin/TenantsFilters";
import { Badge } from "@/components/ds/Badge";
import {
  Table,
  TableContainer,
  TBodyRow,
  TD,
  TH,
  THeadRow,
} from "@/components/ds/Table";
import { EyeIcon, PlusIcon } from "@/components/ui/Icons";
import pool from "@/lib/db";
import { getServerTranslations } from "@/lib/i18n/server";
import { resolveAccessState, type AccessState } from "@/lib/tenant-access";
import {
  DEFAULT_FALLBACK_TIMEZONE,
  formatInZone,
} from "@/lib/timezone";
import { WEBSITE_TEMPLATES } from "@/lib/website-templates";
import Link from "next/link";

type QueryParams = {
  q?: string;
  plan?: string;
  status?: string;
  template?: string;
  sort?: string;
};

const PLAN_OPTIONS = ["solo", "hub", "agency"] as const;
const PLAN_LABELS: Record<(typeof PLAN_OPTIONS)[number], string> = {
  solo: "Solo",
  hub: "Hub",
  agency: "Agency",
};

function formatAdminDate(
  value: string | Date | null,
  locale: "en" | "nl"
): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return formatInZone(
    date,
    DEFAULT_FALLBACK_TIMEZONE,
    { day: "numeric", month: "short", year: "numeric" },
    locale === "nl" ? "nl-NL" : "en-GB"
  );
}

function accessLabel(
  state: AccessState,
  copy: {
    accessPaid: string;
    accessTrial: string;
    accessBeta: string;
    accessExpired: string;
    accessSuspended: string;
  }
): string {
  if (state.kind === "paid") return copy.accessPaid;
  if (state.kind === "trial") {
    return copy.accessTrial.replace("{n}", String(state.daysLeft));
  }
  if (state.kind === "beta") return copy.accessBeta;
  if (state.kind === "suspended") return copy.accessSuspended;
  return copy.accessExpired;
}

function formatWaitingFor(submittedAt: string | Date | null): string | null {
  if (!submittedAt) return null;
  const submitted = new Date(submittedAt).getTime();
  if (Number.isNaN(submitted)) return null;
  const mins = Math.max(0, Math.floor((Date.now() - submitted) / 60_000));
  if (mins < 60) return `waiting ${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 48) return `waiting ${hours}h`;
  const days = Math.floor(hours / 24);
  return `waiting ${days}d`;
}

export default async function AdminTenantsPage({
  searchParams,
}: {
  searchParams: Promise<QueryParams>;
}) {
  const params = await searchParams;
  const q = (params.q ?? "").trim();
  const plan = (params.plan ?? "all").toLowerCase();
  const status = (params.status ?? "all").toLowerCase();
  const template = (params.template ?? "all").toLowerCase();
  const sort = (params.sort ?? "newest").toLowerCase();

  const where: string[] = ["t.is_admin = false"];
  const values: string[] = [];

  if (q) {
    values.push(`%${q}%`);
    where.push(
      `(t.name ILIKE $${values.length} OR t.slug ILIKE $${values.length})`
    );
  }

  if (PLAN_OPTIONS.includes(plan as (typeof PLAN_OPTIONS)[number])) {
    values.push(plan);
    where.push(`t.plan_tier = $${values.length}`);
  }

  if (template !== "all") {
    values.push(template);
    where.push(`COALESCE(t.website_template, 'signuture') = $${values.length}`);
  }

  if (["draft", "pending_approval", "published"].includes(status)) {
    values.push(status);
    where.push(`COALESCE(t.website_status, 'draft') = $${values.length}`);
  }

  const secondaryOrderBy =
    sort === "oldest"
      ? "t.created_at ASC"
      : sort === "name_asc"
        ? "t.name ASC"
        : sort === "name_desc"
          ? "t.name DESC"
          : "t.created_at DESC";

  // Pending review always floats to the top (oldest waiting first), then the
  // chosen secondary sort for everyone else.
  const orderBy = `
    CASE WHEN COALESCE(t.website_status, 'draft') = 'pending_approval' THEN 0 ELSE 1 END ASC,
    CASE
      WHEN COALESCE(t.website_status, 'draft') = 'pending_approval'
      THEN t.website_review_submitted_at
    END ASC NULLS LAST,
    ${secondaryOrderBy}`;

  const result = await pool.query(
    `SELECT
       t.id,
       t.name,
       t.slug,
       t.plan_tier,
       t.primary_color,
       COALESCE(t.website_template, 'signuture') AS website_template,
       COALESCE(t.website_status, 'draft') AS website_status,
       t.created_at,
       t.website_review_submitted_at,
       COALESCE(t.tenant_status, 'trial') AS tenant_status,
       t.trial_ends_at,
       t.stripe_subscription_id,
       COUNT(b.id)::int AS booking_count
     FROM tenants t
     LEFT JOIN bookings b ON t.id = b.tenant_id
     WHERE ${where.join(" AND ")}
     GROUP BY t.id
     ORDER BY ${orderBy}`,
    values
  );

  const tenants = result.rows;
  const { locale, t } = await getServerTranslations();
  const copy = t.admin;

  return (
    <div className="min-w-0">
      <div className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-gray-900 sm:text-2xl">
            Tenants
          </h1>
          <p className="mt-1 text-sm text-gray-500 sm:text-base">
            Manage company accounts, plans, and templates.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/admin/tenants/new"
            className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-lg bg-violet-600 px-4 py-2.5 text-sm font-medium text-white transition-opacity hover:opacity-90 sm:w-auto"
          >
            <PlusIcon size={16} />
            Add Tenant
          </Link>
        </div>
      </div>

      <TenantsFilters
        q={q}
        plan={plan}
        status={status}
        template={template}
        sort={sort}
      />

      <TableContainer className="rounded-2xl border-gray-100">
        {tenants.length === 0 ? (
          <div className="px-6 py-12 text-center text-gray-400 text-sm">
            No tenants found.
          </div>
        ) : (
          <div className="overflow-x-auto overscroll-x-contain [-webkit-overflow-scrolling:touch]">
            <Table className="min-w-[1180px]">
              <thead>
                <THeadRow>
                  <TH>Tenant</TH>
                  <TH>Plan</TH>
                  <TH>Template</TH>
                  <TH>Status</TH>
                  <TH>{copy.trialEnds}</TH>
                  <TH>{copy.access}</TH>
                  <TH>{copy.waitingSince}</TH>
                  <TH>Started</TH>
                  <TH className="text-right">Actions</TH>
                </THeadRow>
              </thead>
              <tbody>
                {tenants.map((tenant) => (
                  <TBodyRow key={tenant.id} interactive={false}>
                    <TD>
                      <div className="flex min-w-0 items-center gap-3">
                        <div
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-xs font-semibold text-white"
                          style={{
                            backgroundColor: tenant.primary_color ?? 'var(--color-brand-600)',
                          }}
                        >
                          {tenant.name.charAt(0)}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate font-medium text-gray-900">
                            {tenant.name}
                          </p>
                          <p className="truncate text-xs text-gray-500">
                            {tenant.slug}.SoloHub.nl
                          </p>
                        </div>
                      </div>
                    </TD>
                    <TD>
                      <Badge variant="brand" className="capitalize">
                        {PLAN_LABELS[tenant.plan_tier as keyof typeof PLAN_LABELS] ??
                          tenant.plan_tier}
                      </Badge>
                    </TD>
                    <TD>
                      <Badge variant="neutral">
                        {WEBSITE_TEMPLATES.find(
                          (item) => item.id === tenant.website_template
                        )?.label ?? tenant.website_template}
                      </Badge>
                    </TD>
                    <TD>
                      <span className="inline-flex flex-col gap-0.5 text-xs font-medium text-gray-700">
                        <span className="inline-flex items-center gap-1.5 capitalize">
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              tenant.website_status === "published"
                                ? "bg-emerald-500"
                                : tenant.website_status === "pending_approval"
                                  ? "bg-amber-500"
                                  : "bg-gray-400"
                            }`}
                          />
                          {tenant.website_status === "pending_approval"
                            ? "Pending approval"
                            : tenant.website_status}
                        </span>
                      </span>
                    </TD>
                    <TD className="text-gray-600">
                      {formatAdminDate(tenant.trial_ends_at, locale)}
                    </TD>
                    <TD className="text-gray-700">
                      {accessLabel(
                        resolveAccessState({
                          tenant_status: tenant.tenant_status,
                          trial_ends_at: tenant.trial_ends_at,
                          stripe_subscription_id: tenant.stripe_subscription_id,
                          website_status: tenant.website_status,
                        }),
                        copy
                      )}
                    </TD>
                    <TD className="text-gray-600">
                      {tenant.website_status === "pending_approval" ? (
                        <span className="inline-flex flex-col">
                          <span>
                            {formatAdminDate(
                              tenant.website_review_submitted_at,
                              locale
                            )}
                          </span>
                          <span className="text-[11px] text-amber-700">
                            {formatWaitingFor(tenant.website_review_submitted_at) ??
                              "waiting"}
                          </span>
                        </span>
                      ) : (
                        "—"
                      )}
                    </TD>
                    <TD className="text-gray-600">
                      {new Date(tenant.created_at).toLocaleDateString("en-US", {
                        month: "short",
                        day: "2-digit",
                        year: "numeric",
                      })}
                    </TD>
                    <TD className="text-right">
                      <Link
                        href={`/admin/tenants/${tenant.id}`}
                        className="inline-flex min-h-9 items-center justify-center rounded-[8px] border border-gray-200 bg-white px-3 text-xs font-medium text-gray-700 transition-colors hover:bg-gray-50"
                      >
                        <EyeIcon
                          size={13}
                          style={{
                            display: "inline",
                            verticalAlign: "middle",
                            marginRight: 4,
                          }}
                        />{" "}
                        View
                      </Link>
                    </TD>
                  </TBodyRow>
                ))}
              </tbody>
            </Table>
          </div>
        )}
        <div className="flex items-center justify-between border-t border-gray-100 px-5 py-4 text-xs text-gray-500">
          <p>
            Showing {tenants.length} tenant{tenants.length === 1 ? "" : "s"}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="rounded border border-gray-200 px-2.5 py-1.5 text-gray-400"
              disabled
            >
              Previous
            </button>
            <button
              type="button"
              className="rounded border border-gray-200 px-2.5 py-1.5 text-gray-400"
              disabled
            >
              Next
            </button>
          </div>
        </div>
      </TableContainer>
    </div>
  );
}
