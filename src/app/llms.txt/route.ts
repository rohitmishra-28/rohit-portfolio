import { content, siteUrl } from "@/content";

// /llms.txt: a plain-text profile for AI assistants and answer engines
// (llmstxt.org), written at build time from the same CMS content as the
// homepage, so it never drifts from what the site says.
export const dynamic = "force-static";

const { site, journey, work, expertise, services, clients } = content;
const abs = (path: string) => (siteUrl ? `${siteUrl}${path}` : path);
const list = (value: string) => value.split(",").map((s) => s.trim()).filter(Boolean);

export function GET() {
  const lines = [
    `# ${site.fullName}`,
    "",
    `> ${site.role} in ${site.locality}, ${site.country === "IN" ? "India" : site.country}. ${site.summary}`,
    "",
    `Also known as: ${list(site.alternateNames).join(", ")}.`,
    ...(site.employer ? [`Currently: ${journey.chapters.at(-1)?.role ?? site.role} at ${site.employer}.`] : []),
    "",
    "## Links",
    "",
    `- [Portfolio](${abs("/")}): homepage with work, career journey, expertise, services and contact`,
    `- [All projects](${abs("/projects")}): every brand worked with, by market`,
    `- [Résumé (PDF)](${abs(site.resume)})`,
    `- [LinkedIn](${site.linkedin})`,
    `- [GitHub](${site.github})`,
    `- Email: ${site.email}`,
    ...(site.bookingApi.trim() ? [`- [Book a 15-minute intro call](${abs("/#contact")}) on Google Meet, from the Contact section (no account needed)`] : []),
    "",
    "## Career",
    "",
    ...journey.chapters.map((c) => `- ${c.dates}: ${c.role}, ${c.company} (${c.location}). ${c.points.map((p) => p.body).join(" ")}`),
    "",
    "## Selected work",
    "",
    ...work.projects.map((p) => `- ${p.href ? `[${p.name}](${p.href})` : p.name}: ${p.title}. ${p.focus}. ${p.stack}.`),
    "",
    "## Clients",
    "",
    ...clients.groups.flatMap((g) => [
      `### ${g.region}`,
      "",
      ...g.clients.map((c) => {
        const sites = c.sites.filter((s) => s.href.trim());
        const links = sites.map((s) => (s.label ? `${s.label}: ${s.href}` : s.href)).join(", ");
        return `- ${c.name}${links ? ` (${links})` : ""}`;
      }),
      "",
    ]),
    "## Expertise",
    "",
    ...expertise.cards.map((c) => `- ${c.title}: ${c.skills}`),
    "",
    `Topics: ${list(site.knowsAbout).join(", ")}.`,
    "",
    "## Services",
    "",
    services.intro,
    "",
    ...services.items.map((s) => `- ${s.title}: ${s.body}`),
    ...(site.bookingApi.trim() ? ["", `To discuss a project, book a 15-minute intro call from the Contact section: ${abs("/#contact")}`] : []),
    "",
    "## Toolkit",
    "",
    ...services.toolkit.map((g) => `- ${g.group}: ${g.items.split("·").map((t) => t.trim()).filter(Boolean).join(", ")}`),
    "",
  ];
  return new Response(lines.join("\n"), { headers: { "content-type": "text/plain; charset=utf-8" } });
}
