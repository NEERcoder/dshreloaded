import PageShell from "../components/PageShell";
import UsageChoice from "../components/UsageChoice";
import { Link } from "../lib/router";
import { privacySummary, privacyReview, privacySections } from "../lib/privacyNotice";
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
      <section className="privacy-review">
        <h2>What still needs review</h2>
        <Paragraph text={privacyReview} />
      </section>
    </article>
  </PageShell>;
}
