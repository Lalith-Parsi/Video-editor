import "server-only";
import nodemailer, { type Transporter } from "nodemailer";

type HireRequestEmail = {
  to: string;
  editorName: string;
  hirerName: string | null;
  hirerCompany: string | null;
  /** Discipline label, e.g. "Motion designer / Animator". */
  discipline: string | null;
  summary: string | null;
  budget: string | null;
  deadline: string | null;
  message: string;
  inboxUrl: string;
  /** Set when the request goes to an agency. */
  agency?: {
    projectScope: string | null;
    /** Service labels, e.g. ["Filming / production", "Editing"]. */
    services: string[];
    timeline: string | null;
  } | null;
};

/** "Name · Company", "Name", "Company" or null. */
function hirerLabel(name: string | null, company: string | null) {
  return [name?.trim(), company?.trim()].filter(Boolean).join(" · ") || null;
}

let transport: Transporter | null = null;

function getTransport(): Transporter | null {
  const url = process.env.SMTP_URL;
  if (!url) return null;
  transport ??= nodemailer.createTransport(url);
  return transport;
}

/** Emails a creator about a new hire request. Best-effort: never throws; the in-app inbox still works. */
export async function notifyEditorOfHireRequest(
  email: HireRequestEmail,
): Promise<boolean> {
  try {
    const t = getTransport();
    if (!t) return false;
    const from = process.env.MAIL_FROM || "Ritmo.ai <no-reply@ritmo.local>";
    const hirer = hirerLabel(email.hirerName, email.hirerCompany);
    const lines = [
      `Hi ${email.editorName},`,
      "",
      `${hirer ?? "A Ritmo.ai hirer"} wants to hire ${email.agency ? "your agency" : "you"} on Ritmo.ai.`,
      "",
      email.discipline ? `Looking for: ${email.discipline}` : null,
      email.summary ? `Project: ${email.summary}` : null,
      email.agency?.projectScope ? `Scope: ${email.agency.projectScope}` : null,
      email.agency?.services.length
        ? `Services needed: ${email.agency.services.join(", ")}`
        : null,
      email.budget ? `Budget: ${email.budget}` : null,
      email.deadline ? `Deadline: ${email.deadline}` : null,
      email.agency?.timeline ? `Timeline: ${email.agency.timeline}` : null,
      "",
      email.message,
      "",
      `Reply from your inbox: ${email.inboxUrl}`,
    ].filter((l): l is string => l !== null);

    await t.sendMail({
      from,
      to: email.to,
      subject: `New ${email.agency ? "project" : "hire"} request from ${hirer ?? "a Ritmo.ai hirer"}`,
      text: lines.join("\n"),
    });
    return true;
  } catch {
    return false;
  }
}
