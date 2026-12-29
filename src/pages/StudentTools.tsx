import {useEffect,useState} from "react";
import PageShell from "../components/PageShell";
import OrganizationMark from "../components/OrganizationMark";
import {useAuth} from "../context/AuthContext";
import {Link} from "../lib/router";
import {supabase} from "../lib/supabase";
import {cue} from "../lib/feedback";
import Messages from "./Messages";

type Award={id:string;name:string;college?:string;team?:string;competition:string;organization:string;issued:string;logo?:string};
function date(a:Award){
 return new Date(a.issued).toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"numeric",timeZone:"Asia/Kolkata"});
}
function image(src?:string){
 return new Promise<HTMLImageElement|null>(resolve=>{
  if(!src || (!src.startsWith("/brand/")&&!src.startsWith("https://")))return resolve(null);
  const im=new Image();
  im.crossOrigin="anonymous";im.referrerPolicy="no-referrer";
  im.onload=()=>resolve(im);im.onerror=()=>resolve(null);
  im.src=src;setTimeout(()=>resolve(null),4500);
 });
}
async function renderAward(a:Award){
 const [brand,org]=await Promise.all([image("/brand/javlin-logo-transparent.png"),image(a.logo),document.fonts.ready]);
 const canvas=document.createElement("canvas");
 canvas.width=1800;canvas.height=1200;
 const g=canvas.getContext("2d")!;
 const navy="#081e3b",blue="#1057cd";
 function line(text:string,y:number,size:number,weight=500,color=navy,width=1420,x=900){
  g.fillStyle=color;g.textAlign="center";
  do{g.font=weight+' '+size+'px "Fira Sans", sans-serif';size--;}while(g.measureText(text).width>width&&size>27);
  g.fillText(text,x,y,width);
 }
 function mark(im:HTMLImageElement|null,label:string,x:number){
  if(!im)return line(label,157,54,800,navy,360,x);
  const scale=Math.min(336/im.width,128/im.height);
  g.drawImage(im,x-im.width*scale/2,136-im.height*scale/2,im.width*scale,im.height*scale);
 }
 g.fillStyle="#fff";g.fillRect(0,0,1800,1200);
 g.strokeStyle=navy;g.lineWidth=9;g.strokeRect(8,8,1784,1184);
 g.strokeStyle="#a9c3e8";g.lineWidth=2;g.strokeRect(32,32,1736,1136);
 for(const flip of [false,true]){
  g.save();if(flip){g.translate(1800,0);g.scale(-1,1);}
  for(const [i,c] of [navy,blue,"#8ac6ff","#ff7933"].entries()){
   g.fillStyle=c;g.beginPath();g.moveTo(8,1192-i*71);g.lineTo(8,1120-i*71);g.lineTo(297-i*71,1192);g.lineTo(224-i*71,1192);g.fill();
  }g.restore();
 }
 if(brand){g.fillStyle=navy;g.beginPath();g.roundRect(70,64,384,144,18);g.fill();}
 mark(brand,"JAVLIN",262);mark(org,a.organization,1538);
 line("Certificate of Participation",323,91,700);
 g.fillStyle="#ff7933";g.fillRect(838,368,124,7);
 line("Presented to",458,38,400);
 line(a.name,561,86,700,blue);
 line([a.college,a.team?"Team "+a.team:"Individual entry"].filter(Boolean).join("   ·   "),628,40);
 line("for registering to participate in",715,35,400);
 line(a.competition,798,61,700);
 line("Organized by "+a.organization,860,38);
 line("Issued "+date(a)+"     •     Officially verified by JAVLIN",966,32,600,blue,1290);
 line("May support an attendance exemption request, subject to college approval.",1024,30,400,navy,1260);
 line("javlin.space/certificate/"+a.id,1106,23,400,"#435974",1210);
 return canvas.toDataURL("image/png");
}

function Credential({award:a,owner,back}:{award:Award;owner:boolean;back:()=>void}){
 const [src,set]=useState(""),[note,tell]=useState("");
 const url=location.origin+"/certificate/"+a.id;
 const title=a.competition+" · Certificate of Participation";
 const issued=new Date(new Date(a.issued).getTime()+19800000).toISOString().split("-");
 const linkedin="https://www.linkedin.com/profile/add?"+new URLSearchParams({startTask:"CERTIFICATION_NAME",name:title,organizationName:"JAVLIN",issueYear:issued[0],issueMonth:String(Number(issued[1])),certId:a.id,certUrl:url});
 useEffect(()=>{let active=true;void renderAward(a).then(data=>{if(active)set(data);}).catch(()=>{if(active)tell("Couldn’t render the certificate. Refresh to try again.");});return()=>{active=false;};},[a]);
 return <>
 {owner && <button className="tool-back" onClick={back}>← My certificates</button>}
 <h1>{owner?"You’ve earned a certificate!":"Verified registration"}</h1>
 <p>{a.name} · {a.competition} · Issued {date(a)}</p>
 <div className="award-layout">
 {src?<img className="award-image" src={src} alt={["Certificate of Participation",a.name,a.college,a.team,a.competition,a.organization,date(a),"Registration verified by JAVLIN"].filter(Boolean).join(", ")}/>:<p role="status">{note||"Preparing certificate…"}</p>}
 <section>
 <h2>{owner?"Share your achievement":"Verified by JAVLIN"}</h2>
 <p>This verifies successful registration. Your college decides whether to grant attendance credit.</p>
 {owner && <>
 <a className="tool-action linkedin" href={linkedin} target="_blank" rel="noreferrer">Add to LinkedIn profile ↗</a>
 <p>Anyone with the link can see the details on this certificate, even if your profile is private.</p>
 <div className="social-row">
 <a href={"https://www.linkedin.com/sharing/share-offsite/?url="+encodeURIComponent(url)} target="_blank" rel="noreferrer">LinkedIn</a>
 <a href={"https://wa.me/?text="+encodeURIComponent(title+" "+url)} target="_blank" rel="noreferrer">WhatsApp</a>
 <a href={"https://twitter.com/intent/tweet?text="+encodeURIComponent(title)+"&url="+encodeURIComponent(url)} target="_blank" rel="noreferrer">X</a>
 <button onClick={async()=>{try{if(navigator.share)await navigator.share({title,url});else{await navigator.clipboard.writeText(url);tell("Link copied.");}}catch(e){if((e as Error).name!=="AbortError")tell(url);}}}>Share</button>
 </div>
 </>}
 {src && <a className="tool-action" download={"JAVLIN-"+a.id.slice(0,10)+".png"} href={src}>Download certificate ↓</a>}
 <p role="status">{note}</p>
 </section></div></>;
}

function Certificates({ticket}:{ticket?:string}){
 const [items,save]=useState<Award[]>(),[chosen,pick]=useState<Award>(),[failed,fail]=useState(false),[retry,again]=useState(0);
 useEffect(()=>{
  let active=true;
  async function load(){
   const r=await supabase?.rpc("participation_certificates",{ticket:ticket||null});
   if(active){if(!r||r.error)fail(true);else save(r.data);}
  }
  void load().catch(()=>{if(active)fail(true);});return()=>{active=false;};
 },[ticket,retry]);
 if(failed)return <button onClick={()=>{fail(false);again(n=>n+1);}}>Couldn’t load certificates. Retry</button>;
 if(!items)return <p role="status">Checking registrations…</p>;
 const a=ticket?items[0]:chosen;
 if(a)return <Credential award={a} owner={!ticket} back={()=>pick(undefined)}/>;
 if(ticket)return <p>We couldn’t verify this certificate. Check the link with its owner.</p>;
 return <><h1>My certificates</h1><p>Available automatically once registration is complete.</p>
 {!items.length && <Link className="tool-action" href="/opportunities/competitions">Explore competitions</Link>}
 {items.map(row=><article className="award-row" key={row.id}>
  <OrganizationMark name={row.organization} logo={row.logo}/>
  <div><h2>{row.competition}</h2><p>{[row.organization,row.team,date(row)].filter(Boolean).join(" · ")}</p></div>
  <button className="tool-action" onClick={()=>{cue("reward");pick(row);}}>Get certificate</button>
 </article>)}</>;
}
export default function StudentTools({path}:{path:string}){
 const {user,loading}=useAuth();
 const chat=path==="/messages",ticket=path.startsWith("/certificate/")?path.split("/")[2]:undefined;
 return <PageShell title={(chat?"Messages":"Certificates")+" | JAVLIN"} noIndex>
 <div className="student-tools">
 {loading?<p>Loading…</p>:!user&&!ticket?<Link href={"/login?next="+encodeURIComponent(path)}>Sign in to continue</Link>:chat?<Messages key={user!.id}/>:<Certificates key={user?.id||"visitor"} ticket={ticket}/>}
 </div></PageShell>;
}
