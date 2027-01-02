import PageShell from "../components/PageShell";
import UsageChoice from "../components/UsageChoice";
import { Link } from "../lib/router";
import { privacySummary, privacyReview, privacyContact, privacySections, retentionNote, retentionSchedule } from "../lib/privacyNotice";
import { PAGE_META } from "../lib/seo";
import "./privacy.css";

function Paragraph({text}:{text:string}) {
  const [before,after]=text.split("hello@javlin.space");
  return <p>{before}{after!==undefined && <><a href="mailto:hello@javlin.space">hello@javlin.space</a>{after}</>}</p>;
}

export default function PrivacyPolicyPage() {
  const {title,description}=PAGE_META["/privacy"];
  return <PageShell title={title} description={description}>
    <article className="privacy-notice">
      <Link href="/" className="privacy-home"><span aria-hidden="true">←</span> Back to home</Link>
      <header>
        <h1>Privacy &amp; your choices</h1>
        <p className="privacy-status">Draft for review</p>
        <p>{privacySummary}</p>
      </header>
      <UsageChoice onPolicy />
      <section className="privacy-topics">
        <h2>How your information is used</h2>
        {privacySections.map(({title,paragraphs})=>
          <details key={title}>
            <summary>{title}</summary>
            {paragraphs.map(text=><Paragraph key={text} text={text}/>)}
          </details>
        )}
      </section>
      <section className="privacy-retention" aria-labelledby="retention">
        <h2 id="retention">How long we keep information</h2>
        <dl>
          {retentionSchedule.map(([kind,duration])=>
            <div key={kind}><dt>{kind}</dt><dd>{duration}</dd></div>
          )}
        </dl>
        <p>{retentionNote}</p>
      </section>
      <section className="privacy-review">
        <h2>Privacy requests and complaints</h2>
        <Paragraph text={privacyContact} />
        <Link href="/settings" className="privacy-settings">Open Settings</Link>
        <Paragraph text={privacyReview} />
      </section>
    </article>
  </PageShell>;
}
