/** An agency's own look on its reports, and the pitches it sends to businesses it wants to win. */
import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { isOrgAdminRole } from "@workspace/config/roles";
import { contactHref, isLogo, type ReportLook } from "@workspace/lib/agency/look";
import {
	addPitch,
	deletePitch,
	listPitches,
	openPitch,
	PITCHES_PER_DAY,
	type PitchView,
} from "@workspace/lib/agency/pitches";
import { lookOfOrganization, removeLook, saveLook } from "@workspace/lib/agency/store";
import { parseCheckInput } from "@workspace/lib/brand-check/input";
import { organizationVisitor, startCheck } from "@workspace/lib/brand-check/store";
import { z } from "zod";
import { requireAuthSession, requireOrganization } from "@/lib/auth/helpers";
import { m } from "@/paraglide/messages";
import { queueCheck } from "@/server/check-queue";

const inOrganization = z.object({ organizationId: z.string() });

async function requireMember(organizationId: string) {
	const session = await requireAuthSession();
	return { session, organization: await requireOrganization(session.user.id, organizationId) };
}

async function requireOrgAdmin(organizationId: string) {
	const { organization } = await requireMember(organizationId);
	if (!isOrgAdminRole(organization.role)) throw new Error(m.look_admins_only());
	return organization;
}

export const getReportLookFn = createServerFn({ method: "GET" })
	.validator(inOrganization)
	.handler(async ({ data }): Promise<{ look: ReportLook | null; canEdit: boolean }> => {
		const { organization } = await requireMember(data.organizationId);
		return { look: await lookOfOrganization(organization.id), canEdit: isOrgAdminRole(organization.role) };
	});

export const saveReportLookFn = createServerFn({ method: "POST" })
	.validator(
		inOrganization.extend({
			name: z.string().trim().min(1).max(80),
			logo: z.string().refine(isLogo).nullable(),
			contact: z.string().trim().max(200),
			hideCredit: z.boolean(),
		}),
	)
	.handler(async ({ data: { organizationId, contact, ...look } }) => {
		const { id } = await requireOrgAdmin(organizationId);
		if (contact && !contactHref(contact)) throw new Error(m.look_contact_problem());
		await saveLook(id, { ...look, contact: contact || null });
	});

export const removeReportLookFn = createServerFn({ method: "POST" })
	.validator(inOrganization)
	.handler(async ({ data }) => {
		const { id } = await requireOrgAdmin(data.organizationId);
		await removeLook(id);
	});

export const listPitchesFn = createServerFn({ method: "GET" })
	.validator(inOrganization)
	.handler(async ({ data }) => {
		const { organization } = await requireMember(data.organizationId);
		const [pitches, look] = await Promise.all([listPitches(organization.id), lookOfOrganization(organization.id)]);
		return { pitches, hasLook: look !== null };
	});

export const createPitchFn = createServerFn({ method: "POST" })
	.validator(
		inOrganization.extend({
			website: z.string().max(300),
			city: z.string().max(100).optional(),
			rival: z.string().max(300).optional(),
			note: z.string().trim().max(1000),
		}),
	)
	.handler(async ({ data }) => {
		const { session, organization } = await requireMember(data.organizationId);
		const parsed = parseCheckInput(data);
		if (!parsed.ok) return { problem: parsed.problem };
		const visitor = organizationVisitor(organization.id);
		const check = await startCheck(parsed.input, visitor, Number.POSITIVE_INFINITY, PITCHES_PER_DAY);
		if (check.status === "visitor_limit" || check.status === "site_limit") return { problem: "pitch_limit" as const };
		if (check.status === "started" && !(await queueCheck(check.id))) return { problem: "could_not_start" as const };
		const token = await addPitch({
			organizationId: organization.id,
			checkToken: check.token,
			note: data.note,
			createdBy: session.user.id,
		});
		return { token };
	});

export const deletePitchFn = createServerFn({ method: "POST" })
	.validator(inOrganization.extend({ id: z.uuid() }))
	.handler(async ({ data }) => {
		const { organization } = await requireMember(data.organizationId);
		await deletePitch(organization.id, data.id);
	});

/** Open to anyone holding the link. */
export const openPitchFn = createServerFn({ method: "GET" })
	.validator(z.object({ token: z.string().max(60) }))
	.handler(({ data }): Promise<PitchView | null> => {
		setResponseHeader("Cache-Control", "private, no-store");
		return openPitch(data.token);
	});
