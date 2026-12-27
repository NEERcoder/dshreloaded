const {chromium} = require(process.env.RUNNER_TEMP + '/node_modules/playwright-core');
(async () => {
 const b=await chromium.launch({channel:"chrome",headless:true});
 try {
 for(const width of [320,390,1280]){
 const page=await b.newPage({viewport:{width,height:860},reducedMotion:'reduce'});
 const errors=[];
 page.on("pageerror",e=>errors.push(e.message.slice(0,120)));
 await page.route("**/*",route=>route.request().url().startsWith("http://127.0.0.1:4173/")?route.continue():route.abort());
 for(const route of ["/","/colleges","/login","/signup","/circle","/college-reviews","/events","/pulse","/crew","/explore/acharya-narendra-dev-college","/opportunities/competitions","/privacy","/terms"]) {
   await page.goto("http://127.0.0.1:4173"+route,{waitUntil:"load"});
   await page.waitForTimeout(400);
   let data=await page.evaluate(()=>{
     const box=n=>n.getBoundingClientRect();
     const small=Array.from(document.querySelectorAll("main p,main blockquote")).filter(t=>box(t).width && t.textContent.length>48 && parseFloat(getComputedStyle(t).fontSize)<16).slice(0,3).map(t=>t.parentElement.className.slice(0,23)+"/"+t.className.slice(0,44)+" "+getComputedStyle(t).fontSize);
     const lows=new Set();
     function luminance(rgb){return rgb.slice(0,3).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0)}
     function col(s){return (s.match(/[.0-9]+/g)||[]).map(Number)}
     function blend(f,b){return f.slice(0,3).map((x,i)=>x*(f[3]??1)+b[i]*(1-(f[3]??1)))}
     for(let node of document.querySelectorAll("#root *")){
       const hint=node.matches("input[placeholder],textarea[placeholder]")&&node.placeholder.trim();
       if(!box(node).width||box(node).height<3 || !hint&&!Array.from(node.childNodes).some(t=>t.nodeType===3&&t.textContent.trim())) continue;
       if(node.closest('[aria-hidden="true"],svg,script,style,.sr-only')) continue;
       let bg=[255,255,255],stack=[],cur=node;
       while(cur){stack.unshift(cur);cur=cur.parentElement}
       for(let e of stack)bg=blend(col(getComputedStyle(e).backgroundColor),bg);
       let fg=blend(col(getComputedStyle(node,hint?'::placeholder':null).color),bg);
       let a=luminance(fg)+.05,b=luminance(bg)+.05,cr=Math.max(a/b,b/a);
       if(cr<4.5)lows.add(node.tagName+"."+node.className.slice(0,56)+" "+(hint||node.innerText).slice(0,18)+" "+cr.toFixed(1))
     }
     return {contrast:[...lows].slice(0,8),width:document.documentElement.scrollWidth,heading:document.querySelector("h1,h2")?.textContent?.slice(0,45),small,topics:document.querySelectorAll('.topic-links a').length}
   });
   if ((width===390 && ["/","/colleges","/opportunities/competitions"].includes(route)) || (width===1280 && route==="/")){
     const shot=(await page.screenshot({type:"jpeg",quality:65})).toString("base64");
     for(let i=0; i<shot.length;i+=6000) console.log("LAYOUT",width,route,shot.slice(i,i+6000));
   }
   console.log("SIZE",width,route,JSON.stringify(data));
 }
 console.log("BROWSER_ERRORS",width,JSON.stringify(errors));await page.close();
 }
 } finally {await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
