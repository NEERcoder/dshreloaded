// Runs only inside an opted-in, opaque (allow-scripts only) document.
// The origin check also keeps review builds and localhost out of the property.
(() => {
  "use strict";
  const site="https://javlin.space";
  if (window===parent || self.origin!=="null" || document.referrer ||
      document.baseURI!==site+"/" || location.href!=="about:srcdoc") return;
  const {group,destination}=document.currentScript.dataset;
  const allowed=["home","events","pulse","colleges","college-videos","college-reviews","mentors",
    "hackathons","internships","competitions","research","certifications"];
  if (!allowed.includes(group) || !/^G-[A-Z0-9]+$/.test(destination)) return;

  const layer=window.dataLayer=[];
  function gtag(){layer.push(arguments);}
  window.gtag=gtag;
  gtag("consent","default",{ad_storage:"denied",ad_user_data:"denied",
    ad_personalization:"denied",analytics_storage:"granted"});
  gtag("js",new Date());
  const page={
    page_title:group,
    page_location:site+(group==="home" ? "/" : "/"+group),
    page_referrer:""
  };
  gtag("config",destination,{...page,send_page_view:false,allow_google_signals:false,
    allow_ad_personalization_signals:false,client_storage:"none",client_id:crypto.randomUUID()});
  gtag("event","page_view",{...page,send_to:destination});
  if (group==="events") {
    window.addEventListener("message",event=>{
      if (event.source!==parent || event.origin!==site || event.data!=="event_registration_complete") return;
      gtag("event","event_registration_complete",{...page,send_to:destination});
    });
  }
  const tag=document.createElement("script");
  tag.async=true;
  tag.referrerPolicy="no-referrer";
  tag.src="https://www.googletagmanager.com/gtag/js?id="+destination;
  document.head.append(tag);
})();
