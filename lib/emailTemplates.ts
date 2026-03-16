// lib/emailTemplates.ts
// Alle e-postmaler for abonnementsvarsler.

function fmt(iso: string | null | undefined): string {
  if (!iso) return "–";
  return new Date(iso).toLocaleDateString("nb-NO", { day: "numeric", month: "long", year: "numeric" });
}

function planLabel(plan: string | null | undefined): string {
  if (plan === "annual")   return "Årlig";
  if (plan === "biannual") return "Halvårlig";
  if (plan === "monthly")  return "Månedlig";
  return "Familio";
}

function wrap(content: string): string {
  return `<!DOCTYPE html>
<html lang="no">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f6f8fa;font-family:system-ui,-apple-system,sans-serif">
  <div style="max-width:520px;margin:32px auto;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e1e4e8">
    <div style="background:#0d1117;padding:20px 28px;display:flex;align-items:center;gap:10px">
      <span style="font-size:22px;font-weight:800;color:#52b375;letter-spacing:-0.5px">Familio</span>
    </div>
    <div style="padding:28px 28px 24px">
      ${content}
    </div>
    <div style="padding:16px 28px;border-top:1px solid #e1e4e8;background:#f6f8fa">
      <p style="margin:0;font-size:12px;color:#6e7781">
        Familio · <a href="https://familio.no" style="color:#6e7781">familio.no</a>
        · Du mottar denne e-posten fordi du er administrator for en Familio-familie.
      </p>
    </div>
  </div>
</body>
</html>`;
}

// 1. Prøveperiode utløper om 7 dager
export function trialEnding7d(trialEndsAt: string): { subject: string; html: string } {
  return {
    subject: "Familio: Prøveperioden utløper om 7 dager",
    html: wrap(`
      <h2 style="margin:0 0 16px;font-size:20px;color:#1a1a1a">Prøveperioden nærmer seg slutten</h2>
      <p style="margin:0 0 12px;color:#444;line-height:1.7">
        Den gratis prøveperioden din utløper <strong>${fmt(trialEndsAt)}</strong>.
      </p>
      <p style="margin:0 0 20px;color:#444;line-height:1.7">
        Etter denne datoen vil abonnementet ditt starte automatisk og du belastes i henhold til valgt plan.
        Ingen handling er nødvendig — Vipps-avtalen håndterer dette for deg.
      </p>
      <p style="margin:0 0 20px;color:#444;line-height:1.7">
        Ønsker du å avslutte før prøveperioden utløper kan du gjøre det under
        <a href="https://familio.no/billing" style="color:#52b375;text-decoration:none">Abonnement</a> i appen.
      </p>
      <div style="background:#f0faf4;border:1px solid #c3e6d0;border-radius:8px;padding:14px 16px">
        <p style="margin:0;font-size:14px;color:#2d6a4f;line-height:1.6">
          💡 Alle familiedata og innstillinger er trygt lagret og fortsetter som normalt etter prøveperioden.
        </p>
      </div>
    `),
  };
}

// 2. Prøveperiode utløper om 3 dager
export function trialEnding3d(trialEndsAt: string): { subject: string; html: string } {
  return {
    subject: "Familio: Påminnelse — prøveperioden utløper om 3 dager",
    html: wrap(`
      <h2 style="margin:0 0 16px;font-size:20px;color:#1a1a1a">Siste påminnelse: prøveperioden utløper snart</h2>
      <p style="margin:0 0 12px;color:#444;line-height:1.7">
        Den gratis prøveperioden din utløper <strong>${fmt(trialEndsAt)}</strong> — om 3 dager.
      </p>
      <p style="margin:0 0 20px;color:#444;line-height:1.7">
        Abonnementet starter automatisk og du belastes i henhold til valgt plan via Vipps.
      </p>
      <p style="margin:0 0 0;color:#444;line-height:1.7">
        Vil du avslutte? Gå til
        <a href="https://familio.no/billing" style="color:#52b375;text-decoration:none">Abonnement</a>
        i appen og klikk «Avslutt abonnement» før prøveperioden utløper.
      </p>
    `),
  };
}

// 3. Mislykket betaling
export function chargeFailed(graceEndsAt: string): { subject: string; html: string } {
  return {
    subject: "Familio: Betaling mislyktes — oppdater betalingsinformasjon",
    html: wrap(`
      <h2 style="margin:0 0 16px;font-size:20px;color:#b91c1c">Betaling mislyktes</h2>
      <p style="margin:0 0 12px;color:#444;line-height:1.7">
        Vi klarte dessverre ikke å gjennomføre betalingen for ditt Familio-abonnement.
      </p>
      <div style="background:#fef2f2;border:1px solid #fecaca;border-radius:8px;padding:14px 16px;margin-bottom:20px">
        <p style="margin:0;font-size:14px;color:#991b1b;line-height:1.6">
          ⚠️ Tilgangen din er midlertidig beholdt til <strong>${fmt(graceEndsAt)}</strong>.
          Etter denne datoen vil tilgangen stenges.
        </p>
      </div>
      <p style="margin:0 0 16px;color:#444;line-height:1.7">
        For å beholde tilgangen, oppdater betalingsinformasjonen din i <strong>Vipps-appen</strong>:
      </p>
      <ol style="margin:0 0 20px;padding-left:20px;color:#444;line-height:1.8">
        <li>Åpne Vipps-appen</li>
        <li>Gå til <strong>Faste betalinger</strong> (eller søk etter «Familio»)</li>
        <li>Oppdater betalingskortet eller betalingsmåten</li>
      </ol>
      <p style="margin:0;color:#6e7781;font-size:13px;line-height:1.6">
        Har du spørsmål? Svar på denne e-posten eller kontakt oss på
        <a href="mailto:hei@familio.no" style="color:#52b375">hei@familio.no</a>.
      </p>
    `),
  };
}

// 4. Kansellering bekreftet
export function cancellationConfirmed(opts: {
  currentPeriodEnd: string | null;
  dataDeleteAt: string;
}): { subject: string; html: string } {
  return {
    subject: "Familio: Abonnement avsluttet",
    html: wrap(`
      <h2 style="margin:0 0 16px;font-size:20px;color:#1a1a1a">Abonnementet er avsluttet</h2>
      <p style="margin:0 0 20px;color:#444;line-height:1.7">
        Vi bekrefter at ditt Familio-abonnement er avsluttet.
      </p>
      <div style="background:#f6f8fa;border:1px solid #e1e4e8;border-radius:8px;padding:16px 18px;margin-bottom:20px">
        <table style="width:100%;border-collapse:collapse">
          ${opts.currentPeriodEnd ? `
          <tr>
            <td style="padding:5px 0;font-size:14px;color:#6e7781">Tilgang til og med</td>
            <td style="padding:5px 0;font-size:14px;color:#1a1a1a;text-align:right;font-weight:600">${fmt(opts.currentPeriodEnd)}</td>
          </tr>` : ""}
          <tr>
            <td style="padding:5px 0;font-size:14px;color:#6e7781">Data slettes</td>
            <td style="padding:5px 0;font-size:14px;color:#1a1a1a;text-align:right;font-weight:600">${fmt(opts.dataDeleteAt)}</td>
          </tr>
        </table>
      </div>
      <p style="margin:0 0 16px;color:#444;line-height:1.7">
        Du kan eksportere familiedataene dine fra admin-panelet i appen frem til datadatoen.
      </p>
      <p style="margin:0 0 0;color:#444;line-height:1.7">
        Angret deg? Du kan starte et nytt abonnement når som helst fra
        <a href="https://familio.no/billing" style="color:#52b375;text-decoration:none">Abonnement-siden</a>.
      </p>
    `),
  };
}

// 5. 14 dager før datadatoen
export function dataDeleteWarning(dataDeleteAt: string): { subject: string; html: string } {
  return {
    subject: "Familio: Familiedata slettes om 14 dager",
    html: wrap(`
      <h2 style="margin:0 0 16px;font-size:20px;color:#b91c1c">Siste varsel: data slettes snart</h2>
      <p style="margin:0 0 12px;color:#444;line-height:1.7">
        All familiedata knyttet til din Familio-konto vil bli permanent slettet
        <strong>${fmt(dataDeleteAt)}</strong> — om 14 dager.
      </p>
      <div style="background:#fef2f2;border:1px solid #fecaca;border-radius:8px;padding:14px 16px;margin-bottom:20px">
        <p style="margin:0;font-size:14px;color:#991b1b;line-height:1.6">
          ⚠️ Dette inkluderer kalender, handleliste, middagsplan, ukepenger, matlager og alle familiemedlemmers data.
          Slettingen kan ikke angres.
        </p>
      </div>
      <p style="margin:0 0 16px;color:#444;line-height:1.7">
        <strong>Vil du beholde dataene?</strong> Start et nytt abonnement fra
        <a href="https://familio.no/billing" style="color:#52b375;text-decoration:none">Abonnement-siden</a>
        før fristen, så stanses slettingen automatisk.
      </p>
      <p style="margin:0;color:#444;line-height:1.7">
        Vil du eksportere data? Logg inn og bruk eksportfunksjonen i admin-panelet.
      </p>
    `),
  };
}

// 6. Betaling gjennomført — kvittering
export function paymentReceipt(opts: {
  plan: string | null;
  amountOere: number;
  nextPeriodEnd: string;
}): { subject: string; html: string } {
  const amount = (opts.amountOere / 100).toFixed(0);
  const label = planLabel(opts.plan);

  return {
    subject: `Familio: Betaling mottatt — ${amount} kr`,
    html: wrap(`
      <h2 style="margin:0 0 16px;font-size:20px;color:#1a1a1a">Betaling gjennomført</h2>
      <p style="margin:0 0 20px;color:#444;line-height:1.7">
        Vi har mottatt betaling for ditt Familio-abonnement. Takk!
      </p>
      <div style="background:#f6f8fa;border:1px solid #e1e4e8;border-radius:8px;padding:16px 18px;margin-bottom:20px">
        <table style="width:100%;border-collapse:collapse">
          <tr>
            <td style="padding:5px 0;font-size:14px;color:#6e7781">Plan</td>
            <td style="padding:5px 0;font-size:14px;color:#1a1a1a;text-align:right;font-weight:600">${label}</td>
          </tr>
          <tr>
            <td style="padding:5px 0;font-size:14px;color:#6e7781">Beløp</td>
            <td style="padding:5px 0;font-size:14px;color:#1a1a1a;text-align:right;font-weight:600">${amount} kr</td>
          </tr>
          <tr>
            <td style="padding:5px 0;font-size:14px;color:#6e7781">Neste forfall</td>
            <td style="padding:5px 0;font-size:14px;color:#1a1a1a;text-align:right;font-weight:600">${fmt(opts.nextPeriodEnd)}</td>
          </tr>
        </table>
      </div>
      <p style="margin:0;color:#6e7781;font-size:13px;line-height:1.6">
        Betalingen er behandlet via Vipps. Du finner kvittering i Vipps-appen under Faste betalinger.
      </p>
    `),
  };
}
