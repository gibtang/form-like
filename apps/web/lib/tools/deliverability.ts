export type DnsLookup = (name: string) => Promise<string[][]>;

export interface DeliverabilityInput {
  domain: string;
  spf: { status: "pass" | "missing" | "invalid"; record: string | null };
  dmarc: { status: "pass" | "missing" | "invalid"; policy: string | null; record: string | null };
  dkim: Array<{ selector: string; status: "found" | "missing"; record: string | null }>;
  verdict: "good" | "needs-work" | "poor";
  fixes: string[];
}

const COMMON_DKIM_SELECTORS = ["default", "google", "selector1", "selector2", "k1"] as const;

function txtRecord(values: string[][]): string | null {
  return values.map((parts) => parts.join("")).find(Boolean) ?? null;
}

export function analyzeDeliverability(domain: string, records: {
  apex: string[][]; dmarc: string[][]; dkim: Array<{ selector: string; records: string[][] }>;
}): DeliverabilityInput {
  const spfRecords = records.apex.map((parts) => parts.join("")).filter((record) => /^v=spf1(?:\s|$)/i.test(record));
  const spf = spfRecords.length === 0 ? null : spfRecords[0];
  const dmarc = txtRecord(records.dmarc);
  const dmarcPolicy = dmarc?.match(/(?:^|;)\s*p\s*=\s*(none|quarantine|reject)(?:;|$)/i)?.[1]?.toLowerCase() ?? null;
  const spfStatus: DeliverabilityInput["spf"]["status"] = spfRecords.length === 0 ? "missing" : spfRecords.length === 1 ? "pass" : "invalid";
  const dmarcStatus: DeliverabilityInput["dmarc"]["status"] = !dmarc ? "missing" : dmarcPolicy ? "pass" : "invalid";
  const dkim = records.dkim.map(({ selector, records: values }) => ({
    selector,
    status: values.some((parts) => /(?:^|;)\s*(?:v=DKIM1|p=)\s*/i.test(parts.join(""))) ? "found" as const : "missing" as const,
    record: txtRecord(values),
  }));
  const foundDkim = dkim.some((item) => item.status === "found");
  const good = spfStatus === "pass" && dmarcStatus === "pass" && foundDkim;
  const poor = spfStatus !== "pass" && dmarcStatus !== "pass" && !foundDkim;
  const fixes: string[] = [];
  if (spfStatus !== "pass") fixes.push(spfStatus === "missing" ? `Add one SPF TXT record at ${domain} beginning with "v=spf1" and authorizing your mail provider.` : `Keep exactly one SPF TXT record at ${domain}; merge provider mechanisms into it.`);
  if (dmarcStatus !== "pass") fixes.push(`Add a TXT record at _dmarc.${domain} with value "v=DMARC1; p=none; rua=mailto:postmaster@${domain}" (then move to quarantine/reject after monitoring).`);
  if (!foundDkim) fixes.push("Enable DKIM with your email provider, then publish its selector TXT or CNAME records; this checker probes common selectors only.");
  return {
    domain,
    spf: { status: spfStatus, record: spf ?? null },
    dmarc: { status: dmarcStatus, policy: dmarcPolicy, record: dmarc },
    dkim,
    verdict: good ? "good" : poor ? "poor" : "needs-work",
    fixes,
  };
}

export async function checkDeliverability(domain: string, lookupTxt: DnsLookup): Promise<DeliverabilityInput> {
  const selectors = [...COMMON_DKIM_SELECTORS];
  const [apex, dmarc, ...dkim] = await Promise.all([
    lookupTxt(domain),
    lookupTxt(`_dmarc.${domain}`),
    ...selectors.map((selector) => lookupTxt(`${selector}._domainkey.${domain}`).catch(() => [])),
  ]);
  return analyzeDeliverability(domain, {
    apex,
    dmarc,
    dkim: selectors.map((selector, index) => ({ selector, records: dkim[index] ?? [] })),
  });
}
