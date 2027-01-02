// Run before creating a client. Never print URLs, keys or values in errors.
export function checkTarget(pages,env) {
  if(pages.CF_PAGES!=="1") return;
  if(!pages.CF_PAGES_BRANCH) throw Error("Missing Pages branch. Cannot identify the build environment.");
  const url=env.VITE_SUPABASE_URL;
  const key=env.VITE_SUPABASE_ANON_KEY;
  if(!url || !key || key==="fixture-only" || /^https:\/\/mock\.supabase\.co\b/i.test(url))
    throw Error("Pages needs an explicit public Supabase configuration.");
  // Only a publishable key or the legacy anonymous key belongs in a client.
  if(!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) {
    let anon=false;
    try {
      const parts=key.split(".");
      anon=parts.length===3 && JSON.parse(Buffer.from(parts[1],"base64url")).role==="anon";
    } catch { /* Refuse service credentials and unknown formats. */ }
    if(!anon) throw Error("Use a Supabase publishable or anonymous key for Pages.");
  }
  if(pages.CF_PAGES_BRANCH==="main") return;

  // Bind preview builds to the separately verified staging project. Hostnames
  // here are non-secret operator settings, outside the VITE_ namespace.
  const stage=pages.JAVLIN_STAGING_SUPABASE_HOST;
  const live=pages.JAVLIN_PRODUCTION_SUPABASE_HOST;
  const project=/^[a-z0-9]{20}\.supabase\.co$/;
  if(!project.test(stage) || !project.test(live) || stage===live ||
     (url!=="https://"+stage && url!=="https://"+stage+"/"))
    throw Error("Preview blocked. Verify distinct production and staging hosts and point the preview at staging.");
}
