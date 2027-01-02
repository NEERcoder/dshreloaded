import { Link } from "../lib/router";
import Icon from "./Icon";
import SoundSwitch from "./SoundSwitch";
import { EXTERNAL_LINK_PROPS, ORGANIZER_CTA, ORGANIZER_FORM_URL } from "../lib/organizerCta";

const groups = [
  ["Discover", [
    ["Competitions","/opportunities/competitions"], ["Internships","/opportunities/internships"],
    ["Explore Field","/field"], ["Find a team","/crew"], ["Assessments","/assessments"],
  ]],
  ["Campus", [
    ["Colleges","/colleges"], ["Meet mentors","/mentors"], ["College videos","/college-videos"],
    ["Student reviews","/college-reviews"], ["Join JAVLIN","/join"],
  ]],
  ["Community", [
    ["Circle","/circle"], ["Pulse","/pulse"], ["Dashboard","/dashboard"],
    ["Notifications","/notifications"], ["Settings","/settings"],
  ]],
] as const;

export default function Footer() {
  return (
    <footer className="launch-footer">
      <div className="container-px">
        <div className="launch-grid">
          <div className="launch-intro">
            <Link href="/" className="launch-logo">
              <img src="/brand/javlin-nav.webp" alt="JAVLIN" width="132" height="46" loading="lazy"/>
            </Link>
            <p>Shoot your shot<span>.</span></p>
            <div className="launch-social">
              <a href="https://www.instagram.com/javlin.space/" aria-label="JAVLIN on Instagram" {...EXTERNAL_LINK_PROPS}><Icon name="instagram"/></a>
              <a href="https://www.linkedin.com/company/javlin-shoot-your-shot" aria-label="JAVLIN on LinkedIn" {...EXTERNAL_LINK_PROPS}><Icon name="linkedin"/></a>
              <a href="mailto:hello@javlin.space">hello@javlin.space</a>
            </div>
          </div>
          {groups.map(([title,links])=><nav key={title} aria-label={title+" links"}>
            <h2>{title}</h2>
            {links.map(([label,href])=><Link key={href} href={href}><span className={href === "/pulse" ? "pulse-name" : undefined}>{label}</span></Link>)}
          </nav>)}
          <div className="launch-event">
            <svg viewBox="0 0 180 100" fill="none" aria-hidden="true">
              {Array.from({length:8},(_,i)=><path key={i} d={`M0 ${80+i*5} Q95 ${105+i*4} 155 18`} stroke="currentColor" strokeWidth="1.3"/>)}
              <path d="m116 30 49-25-16 54-7-26Z" fill="#ff9946"/>
            </svg>
            <h2>Hosting an event?</h2>
            <a href={ORGANIZER_FORM_URL} {...EXTERNAL_LINK_PROPS}>{ORGANIZER_CTA.label}<Icon name="arrow"/></a>
          </div>
        </div>
        <div className="launch-legal">
          <span>© {new Date().getFullYear()} JAVLIN</span>
          <Link href="/terms">Terms</Link><Link href="/privacy">Privacy &amp; analytics</Link>
          <SoundSwitch/>
          <button aria-label="Back to top" onClick={()=>window.scrollTo({top:0,behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"})}>↑</button>
        </div>
      </div>
    </footer>
  );
}
